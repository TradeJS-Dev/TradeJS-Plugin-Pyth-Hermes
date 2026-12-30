# Pyth Hermes for TradeJS

[По-русски](README.ru.md) · [Marketplace](https://tradejs.dev/marketplace/pyth-hermes) · [@pythnetwork/hermes-client 3.1.0](https://www.npmjs.com/package/@pythnetwork/hermes-client)

Observe Pyth BTC/USD prices and confidence intervals in TradeJS with publication and receipt times. The read-only pyth-hermes.btcUsd dataset records the latest BTC/USD tick. A price published at second 10 and received at second 13 stays hidden at second 12. Observations older than 60 seconds are stale. Use a TradeJS build with dataProviders, tested on 3.1.31-beta.365 and later in the same beta line.

> **[Trading risks](https://docs.tradejs.dev/introduction/trading-risks)**
>
> Data can be delayed or incomplete. The data and examples do not constitute investment advice. Trading can result in losses.

## Installation

Node.js 24 · TradeJS 3.1.31-beta.365 · [Pyth API keys](https://docs.pyth.network/pro/acquire-api-key)

```sh
npm install --save-exact @tradejs/plugin-pyth-hermes
```

Add the package to the existing list in tradejs.config.ts.

```ts
dataProviders: ['@tradejs/plugin-pyth-hermes'],
```

## Example

This offline example checks a delayed observation. For live reads set TRADEJS_DATA_PYTH_API_KEY on the server. Use the Pyth account menu under API keys → New API key. The helper fetchLatest() uses the Hermes client. In TradeJS use data:sync with subject global, dataset pyth-hermes.btcUsd and a current time range.

```sh
node --input-type=module <<'JS'
import { priceAt } from '@tradejs/plugin-pyth-hermes';
const tick = { publishedAt: 10000, receivedAt: 13000, priceUsd: 50000, confidenceUsd: 2 };
console.log(priceAt([tick], 12000)); // null
console.log(priceAt([tick], 13000)?.priceUsd); // 50000
JS
```

The quote unit is USD. The source supplies a snapshot only, with no historical backfill or order placement. A Pyth API key with feed access is required for network requests.

## Local checks

```sh
corepack enable
yarn install --immutable
yarn checks
```

MIT · [TradeJS](https://tradejs.dev)
