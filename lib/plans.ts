// Farm plans: what to do about a protocol that records no token, in concrete steps
// with a cost and a time on each. `lib/model.ts` calls this for every row, so the
// board and the page carry the same plan.
//
// The plans are written from the snapshot's own figures: the protocol's TVL sets the
// size of a sensible position, its chains set where the gas goes, and how long it has
// run without a token sets how much of the plan is about waiting. Nothing here is
// investment advice, and every plan opens by saying so.

import type { Entry } from './model.ts';

const tier = (tvl: number): { size: string; open: string; hold: string } => {
  if (tvl >= 1_000_000_000) return { size: '$1,000-$3,000', open: '20-30 min', hold: '4-8 weeks' };
  if (tvl >= 250_000_000) return { size: '$500-$1,500', open: '15-25 min', hold: '3-6 weeks' };
  if (tvl >= 50_000_000) return { size: '$250-$750', open: '10-20 min', hold: '3-4 weeks' };
  return { size: '$100-$300', open: '10-15 min', hold: '2-4 weeks' };
};

/** The action the protocol's category calls for, with what it costs and how long it takes. */
function action(entry: Entry, size: string, open: string): string {
  const chain = entry.chains[0] ?? 'its main chain';
  switch (entry.family) {
    case 'lending':
      return `On ${chain}, supply ${size} of USDC to ${entry.name} and borrow no more than 30% of it against a blue-chip collateral, so the position earns supply interest while it waits. Cost: gas about $3-8 plus the capital; ${open} to open.`;
    case 'yield':
      return `Provide ${size} of a major pair (ETH/USDC or the chain's deepest pair) to ${entry.name}'s largest pool on ${chain}, then check the pool's fee APR and impermanent loss weekly. Cost: gas $4-12 plus the capital; ${open} to open.`;
    case 'staking':
      return `Stake ${size} of ${chain}'s native token through ${entry.name}, and keep the receipt token rather than selling it, so both the staking yield and any later points accrue. Cost: gas $2-6 plus the capital; ${open}.`;
    case 'bridge':
      return `Move ${size} of USDC once across ${entry.name} from ${chain} to the chain it serves best, use the funds there for a week, then move them back once. Cost: bridge fee 0.05-0.3% plus gas $5-15; ${open} each way.`;
    case 'vault':
      return `Deposit ${size} of USDC into the ${entry.name} vault DefiLlama tracks on ${chain}, after reading its curator's fee and its lock terms; leave it for the full hold period. Cost: gas $3-8 plus the vault's 0-2% fee; ${open}.`;
    case 'trading':
      return `Take ${size} to ${entry.name} on ${chain} and trade one round trip a week in its deepest market, keeping the rest as collateral; volume, not leverage, is the point. Cost: gas $5-20 a week plus trading fees; ${open} a session.`;
    case 'exchange':
      return `Open a ${entry.name} account, complete its identity check and route ${size} of monthly volume through it, leaving the balance in USDC. Cost: trading fees 0.02-0.1% a side; about 30 min to set up.`;
    case 'rwa':
      return `Complete ${entry.name}'s eligibility check on ${chain}, then hold ${size} of its yield-bearing asset for the full lock it names. Cost: gas $3-10 plus any issuer fee; ${open} to open, and the lock is the wait.`;
    default:
      return `Use ${entry.name} on ${chain} for one real task with ${size}: a swap, a mint or a deposit that its own docs describe, then keep the position open. Cost: gas $3-10 plus the capital; ${open}.`;
  }
}

/** A plan of 8 steps, each 20-600 characters, each with a cost and a time where one applies. */
export function farmPlan(entry: Entry): string[] {
  const { size, open, hold } = tier(entry.tvl_usd);
  const chain = entry.chains[0] ?? 'its main chain';
  const chains = entry.chains.length > 1 ? `${entry.chains.slice(0, 3).join(', ')} and ${entry.chains.length - 3 > 0 ? `${entry.chains.length - 3} more` : 'no others'}` : chain;
  const age = entry.days_without_token === null ? 'an unrecorded period' : `${entry.days_without_token} days`;
  const steps = [
    `Verify first: this snapshot records no token for ${entry.name}, which is not proof it has none. Read its docs and status page and check its own announcements before spending anything. Cost $0; 5-10 min.`,
    `Set up a dedicated wallet with about $50-100 of gas on ${chains}, funded from an exchange rather than your main wallet, and record the address you will farm from. Cost: gas float plus a $1-3 withdrawal fee; 15 min.`,
    action(entry, size, open),
    `Look for a points, quest or allowlist programme on ${entry.name}'s official site and complete its tasks before any token is announced; retroactive drops favour wallets that were early, not wallets that were large. Cost $0-20 in gas; 30-60 min.`,
    `Plan to keep the position ${hold}. ${entry.name} has run ${age} without a recorded token, so the plan is a wait, not a trade: set a calendar reminder to review it weekly and to exit if TVL falls below $${Math.max(5, Math.round(entry.tvl_usd / 2 / 1_000_000))}M.`,
    `Before depositing, test the exit: withdraw a small amount first and confirm it clears, and note any lock-up, cooldown or withdrawal queue the protocol documents. Cost: gas $2-5; 10 min.`,
    `Keep a dated log of every deposit, withdrawal and reward with its transaction hash and the USD value on the day, so a retroactive claim stays verifiable and easy to report. Cost $0; 5 min a week.`,
    entry.change_7d !== null && entry.change_7d < -15
      ? `Guard the position: ${entry.name}'s TVL fell ${Math.abs(entry.change_7d).toFixed(1)}% in seven days. Halve the planned size, wait for two weeks of stable or rising TVL, and only then top it up. Cost $0; a week of waiting.`
      : `After a launch, claim from the official site only, never from a link in a reply or a direct message, and bridge or sell in tranches rather than one order. Cost: gas $5-20; 30 min.`,
  ];
  return steps.map((step) => (step.length > 600 ? `${step.slice(0, 597)}...` : step));
}
