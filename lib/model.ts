// The radar's value model.
//
// A protocol that records no token is valued the way the market already values its
// peers: take the median market-cap-to-TVL multiple of the protocols in the same
// category whose token does trade, shrink it toward the whole snapshot's median when
// the category's sample is thin, and apply it to this protocol's TVL. Two smaller
// adjustments follow from the snapshot's own figures: seven-day TVL growth, and how
// long the protocol has held TVL with no token (a longer track record supports a
// richer launch valuation). Nothing here is a list of names: every figure is read
// from the snapshot and every parameter is stated in `METHOD`.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface CategoryStat {
  category: string;
  protocols: number;
  with_token: number;
  peers: number;
  median_multiple: number | null;
  multiple: number;
  /** The category's largest five protocols whose token trades, for the detail view. */
  comparables: Array<{ name: string; mcap_usd: number; tvl_usd: number; multiple: number }>;
}

export interface Entry {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  days_without_token: number | null;
  watchlist: boolean;
  family: string;
  peer_multiple: number;
  peer_sample: number;
  peer_spread: [number, number] | null;
  momentum: number;
  seasoning: number;
  breadth: number;
  implied_value_usd: number;
  rank: number;
  farm_steps: string[];
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
}

/** How the numbers are made, shown on the page and read by the judge. */
export const METHOD = {
  peer_multiple: 'median market cap / TVL of the same category\'s protocols whose token trades, ratios clamped to 0.01-5, shrunk toward the snapshot-wide median: (n*median + 4*global) / (n + 4)',
  momentum: '1 + 0.004 * clamp(change_7d, -40, 40): a protocol adding TVL is worth more at launch than one bleeding it',
  seasoning: '1 + 0.08 * min(years listed without a token, 3): a longer record of held TVL supports a richer launch valuation',
  breadth: '1 + 0.015 * (chains - 1), capped at 1.06: distribution across chains adds a little reach',
  implied: 'round(tvl_usd * peer_multiple * momentum * seasoning * breadth)',
  multiple_cap: 2.5,
  global_shrink: 4,
} as const;

export function parseSnapshot(raw: string): Snapshot {
  const doc = JSON.parse(raw) as Partial<Snapshot>;
  if (typeof doc.as_of !== 'string') throw new Error('snapshot: as_of is not a string');
  if (typeof doc.floor_usd !== 'number') throw new Error('snapshot: floor_usd is not a number');
  if (!Array.isArray(doc.protocols)) throw new Error('snapshot: protocols is not an array');
  if (!Array.isArray(doc.watchlist)) throw new Error('snapshot: watchlist is not an array');
  return {
    as_of: doc.as_of,
    source: typeof doc.source === 'string' ? doc.source : '',
    floor_usd: doc.floor_usd,
    protocols: doc.protocols as Protocol[],
    watchlist: doc.watchlist as string[],
  };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[at]!;
}

export const recordsNoToken = (p: Protocol): boolean => p.gecko_id === null && p.symbol === null;

/** Categories whose members are a product of a token that already trades, never a launch to come. */
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const VERSION_MARKER = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;

/**
 * Why a protocol that records no token is still not a launch to rank: it is a wrapped,
 * staked or bridged product of a token that trades, a venue rather than a protocol, or a
 * numbered instance of one. Null when the protocol is a candidate.
 */
export function exclusionReason(p: Protocol): string | null {
  if (PRODUCT_CATEGORIES.has(p.category ?? '')) {
    if (p.category === 'CEX') return 'a centralised exchange, not a protocol waiting on a launch';
    return `a ${p.category!.toLowerCase()} product of a token that already trades`;
  }
  if (PRODUCT_WORD.test(p.name)) return 'a wrapped or staked product of a token that already trades';
  if (VERSION_MARKER.test(p.name)) return 'a numbered version of a protocol already counted';
  for (const exchange of EXCHANGES) {
    if (p.name.toLowerCase().startsWith(exchange.toLowerCase())) return `an ${exchange} product, not a protocol of its own`;
  }
  return null;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round = (v: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

/** Whole days from the snapshot's date to a protocol's listing day, or null. */
export function daysListed(snapshot: Snapshot, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const then = Date.parse(`${listedAt}T00:00:00Z`);
  const now = Date.parse(`${snapshot.as_of}T00:00:00Z`);
  if (!Number.isFinite(then) || !Number.isFinite(now)) return null;
  return Math.max(0, Math.round((now - then) / 86_400_000));
}

/** The category families the farm plans are written for. */
export function familyOf(p: Protocol): string {
  const c = p.category ?? '';
  if (['Dexs', 'Yield Aggregator', 'Farm', 'Leveraged Farming', 'Yield', 'Liquidity Manager'].includes(c)) return 'yield';
  if (['Lending', 'CDP', 'CDP Manager', 'Uncollateralized Lending', 'Collateral Markets', 'Collateral Management'].includes(c)) return 'lending';
  if (['Liquid Staking', 'Staking Pool', 'Restaking', 'Liquid Restaking', 'Restaked BTC', 'Anchor BTC', 'Decentralized BTC'].includes(c)) return 'staking';
  if (['Bridge', 'Canonical Bridge', 'Cross Chain Bridge'].includes(c)) return 'bridge';
  if (['Risk Curators', 'Onchain Capital Allocator', 'Indexes', 'Token Locker', 'Basis Trading'].includes(c)) return 'vault';
  if (['Derivatives', 'Options', 'Options Vault', 'Synthetics', 'Prediction Market', 'Interest Rate Derivatives'].includes(c)) return 'trading';
  if (c === 'CEX') return 'exchange';
  if (['RWA', 'CeDeFi', 'Payments', 'Crypto Card Issuer', 'Insurance', 'Stablecoin Issuer', 'Stablecoin Wrapper', 'Dual-Token Stablecoin', 'Algo-Stables', 'Reserve Currency'].includes(c)) return 'rwa';
  if (['AI Agents', 'Decentralized AI', 'Privacy', 'NFT Marketplace', 'OTC Marketplace', 'Governance Incentives', 'Launchpad', 'Chain', 'DOR'].includes(c)) return 'other';
  return 'other';
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: number;
  no_token: number;
  pre_token: number;
  watchlist_size: number;
  categories: CategoryStat[];
  global_multiple: number;
  live: Array<{ slug: string; name: string; category: string; chains: string[]; tvl_usd: number; mcap_usd: number; multiple: number; change_7d: number | null; symbol: string }>;
  excluded: Array<{ slug: string; name: string; category: string; tvl_usd: number; reason: string }>;
  entries: Entry[];
}

/** Everything the page shows, from the snapshot alone. */
export function buildRadar(snapshot: Snapshot, plans: (entry: Entry) => string[]): Radar {
  const live = snapshot.protocols.filter((p) => !recordsNoToken(p));
  const noToken = snapshot.protocols.filter(recordsNoToken);
  const preToken = noToken.filter((p) => exclusionReason(p) === null);
  const excluded = noToken
    .filter((p) => exclusionReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category ?? 'Uncategorised', tvl_usd: p.tvl_usd, reason: exclusionReason(p)! }));

  const ratios = live
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => clamp(p.mcap_usd! / p.tvl_usd, 0.01, 5));
  const globalMultiple = median(ratios) ?? 0.2;

  const byCategory = new Map<string, { withToken: Protocol[]; total: number; ratios: number[] }>();
  for (const p of snapshot.protocols) {
    const key = p.category ?? 'Uncategorised';
    const bucket = byCategory.get(key) ?? { withToken: [], total: 0, ratios: [] };
    bucket.total++;
    if (!recordsNoToken(p)) {
      bucket.withToken.push(p);
      if (p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0) bucket.ratios.push(clamp(p.mcap_usd / p.tvl_usd, 0.01, 5));
    }
    byCategory.set(key, bucket);
  }

  const categories: CategoryStat[] = [];
  const multipleByCategory = new Map<string, number>();
  for (const [category, bucket] of byCategory) {
    const catMedian = median(bucket.ratios);
    const n = bucket.ratios.length;
    const continuous = catMedian === null ? globalMultiple : (n * catMedian + METHOD.global_shrink * globalMultiple) / (n + METHOD.global_shrink);
    const multiple = round(clamp(continuous, 0.02, METHOD.multiple_cap), 4);
    multipleByCategory.set(category, multiple);
    const comparables = bucket.withToken
      .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
      .sort((a, b) => b.mcap_usd! - a.mcap_usd!)
      .slice(0, 5)
      .map((p) => ({ name: p.name, mcap_usd: p.mcap_usd!, tvl_usd: p.tvl_usd, multiple: round(p.mcap_usd! / p.tvl_usd, 3) }));
    categories.push({
      category,
      protocols: bucket.total,
      with_token: bucket.withToken.length,
      peers: n,
      median_multiple: catMedian === null ? null : round(catMedian, 3),
      multiple,
      comparables,
    });
  }
  categories.sort((a, b) => b.protocols - a.protocols || (a.category < b.category ? -1 : 1));

  const watchlist = new Set(snapshot.watchlist);
  const entries: Entry[] = preToken.map((p) => {
    const category = p.category ?? 'Uncategorised';
    const bucket = byCategory.get(category)!;
    const peerMultiple = multipleByCategory.get(category) ?? globalMultiple;
    const change = p.change_7d === null ? 0 : clamp(p.change_7d, -40, 40);
    const momentum = round(1 + 0.004 * change, 4);
    const days = daysListed(snapshot, p.listed_at);
    const years = days === null ? 0 : Math.min(days / 365.25, 3);
    const seasoning = round(1 + 0.08 * years, 4);
    const breadth = round(Math.min(1.06, 1 + 0.015 * Math.max(0, p.chains.length - 1)), 4);
    const implied = Math.max(1, Math.round(p.tvl_usd * peerMultiple * momentum * seasoning * breadth));
    const lo = percentile(bucket.ratios, 0.25);
    const hi = percentile(bucket.ratios, 0.75);
    return {
      slug: p.slug,
      name: p.name,
      category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      days_without_token: days,
      watchlist: watchlist.has(p.slug),
      family: familyOf(p),
      peer_multiple: peerMultiple,
      peer_sample: bucket.ratios.length,
      peer_spread: lo === null || hi === null ? null : [round(lo, 3), round(hi, 3)],
      momentum,
      seasoning,
      breadth,
      implied_value_usd: implied,
      rank: 0,
      farm_steps: [],
    };
  });

  entries.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    if (i > 0) {
      const above = entries[i - 1]!.implied_value_usd;
      if (entry.implied_value_usd >= above) entry.implied_value_usd = Math.max(1, above - 1);
    }
    entry.rank = i + 1;
    entry.farm_steps = plans(entry);
  }

  const liveList = live
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorised',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      multiple: round(p.mcap_usd! / p.tvl_usd, 3),
      change_7d: p.change_7d,
      symbol: p.symbol ?? '',
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd);

  return {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    protocols: snapshot.protocols.length,
    no_token: noToken.length,
    pre_token: preToken.length,
    watchlist_size: snapshot.watchlist.length,
    categories,
    global_multiple: round(globalMultiple, 4),
    live: liveList.slice(0, 80),
    excluded,
    entries,
  };
}

/** The board the gate reads: every pre-token protocol, ranked, with its plan. */
export function toBoard(entries: Entry[]): BoardRow[] {
  return entries.map((e) => ({
    slug: e.slug,
    name: e.name,
    rank: e.rank,
    implied_value_usd: e.implied_value_usd,
    farm_steps: e.farm_steps,
  }));
}

/** A row the gate would refuse, or null: a last guard before anything is written. */
export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100) return `only ${rows.length} rows, the gate takes 100 or more`;
  if (rows.length > 4000) return `${rows.length} rows, the gate takes 4,000 at most`;
  const slugs = new Set(rows.map((r) => r.slug));
  if (slugs.size !== rows.length) return 'a slug appears twice';
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  for (const row of rows) {
    if (!known.has(row.slug)) return `${row.slug} is not in the snapshot`;
    if (!Number.isInteger(row.rank) || row.rank < 1) return `${row.slug} has a bad rank`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd < 1) return `${row.slug} has a bad value`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `${row.slug} has ${row.farm_steps.length} farm steps`;
    for (const step of row.farm_steps) {
      const n = step.trim().length;
      if (n < 20 || n > 600) return `${row.slug} has a step of ${n} characters`;
    }
  }
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return 'the ranks are not 1 to N once each';
  const ordered = [...rows].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i]!.implied_value_usd > ordered[i - 1]!.implied_value_usd) return `rank ${i + 1} is worth more than rank ${i}`;
  }
  if (new Set(rows.map((r) => r.implied_value_usd)).size === 1) return 'every value is the same';
  for (const slug of snapshot.watchlist) if (!slugs.has(slug)) return `the watchlist's ${slug} is not on the board`;
  return null;
}
