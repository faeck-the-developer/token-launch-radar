# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/faeck-the-developer/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/faeck-the-developer/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar reads one sealed DefiLlama snapshot of 758 protocols and ranks the 198 that record no token by what a launch would be worth: its category's median market-cap-to-TVL multiple applied to its TVL, tilted by seven-day growth and by how long it has held that TVL without a token. Each row carries a farm plan with its costs and times. The dashboard is plain HTML, CSS and JavaScript — a sortable, filterable board, a detail view for every protocol, and the method written out.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

The program reads the snapshot, writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. In the grader `/input/snapshot.json` is mounted and `/output` is the destination, so `node main.ts` alone is the graded run. Node 22.18 or later runs the TypeScript as it is; there is nothing to install.

What it does, in four steps:

- **Split the field.** A protocol with a CoinGecko id or a symbol has a token that trades. Of the ones that record neither, a wrapped, staked or bridged product of a trading token, a centralised venue and a numbered version are set aside, which leaves 198 ranked — 40 of them on the bounty's watchlist, and 158 below its floor that the radar finds anyway.
- **Read the peers' multiple.** Per category, the median market cap ÷ TVL of the protocols whose token trades, each ratio clamped to 0.01–5, shrunk toward the snapshot-wide 0.214× when the category has few peers.
- **Apply it.** TVL × peer multiple × momentum (seven-day growth) × track record (years without a token) × chain breadth, every parameter fixed in `lib/model.ts`.
- **Check the board.** Ranks 1–N, values non-increasing, every watchlist slug covered, 3–12 farm steps of 20–600 characters a row, then the dossier the judge reads is built with the bounty's own library in `vendor/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=5v486ntk&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
