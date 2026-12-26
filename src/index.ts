import { HermesClient } from '@pythnetwork/hermes-client';
import { defineDataProviderPlugin } from '@tradejs/core/config';
import type {
  DataSet,
  DataObservation,
  DataProjection,
  DataProviderEntry,
} from '@tradejs/types';

export const btcUsdId =
  'e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43';
const base = 'https://pyth.dourolabs.app/hermes';
const age = 60_000;
export interface PriceTick {
  publishedAt: number;
  receivedAt: number;
  priceUsd: number;
  confidenceUsd: number;
}
function record(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === 'object' && !Array.isArray(x);
}
function time(x: unknown): x is number {
  return typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
}

export function parseUpdate(raw: unknown, receivedAt: number): PriceTick {
  if (!record(raw) || !Array.isArray(raw.parsed) || raw.parsed.length !== 1)
    throw Error('Expected exactly one parsed BTC/USD update');
  const item: unknown = raw.parsed[0];
  if (!record(item) || item.id !== btcUsdId || !record(item.price))
    throw Error('Invalid BTC/USD feed');
  const { price, conf, expo, publish_time } = item.price;
  if (
    typeof price !== 'string' ||
    typeof conf !== 'string' ||
    !/^\d+$/.test(price) ||
    !/^\d+$/.test(conf) ||
    !Number.isSafeInteger(Number(price)) ||
    !Number.isSafeInteger(Number(conf)) ||
    Number(price) <= 0 ||
    typeof expo !== 'number' ||
    !Number.isInteger(expo) ||
    Math.abs(expo) > 18 ||
    !time(publish_time) ||
    !time(publish_time * 1000) ||
    !time(receivedAt)
  )
    throw Error('Invalid Hermes price or time');
  return {
    priceUsd: Number(price + 'e' + expo),
    confidenceUsd: Number(conf + 'e' + expo),
    publishedAt: publish_time * 1000,
    receivedAt,
  };
}

// Direct SDK access for Node consumers. The TradeJS collector below uses the
// host transport so that its request budget, auth and cancellation remain in force.
export async function fetchLatest(signal?: AbortSignal): Promise<PriceTick> {
  const accessToken = process.env.TRADEJS_DATA_PYTH_API_KEY;
  if (!accessToken) throw Error('Set TRADEJS_DATA_PYTH_API_KEY on the server');
  const client = new HermesClient(base, {
    accessToken,
    httpRetries: 0,
    timeout: 10000,
  });
  const response = await client.getLatestPriceUpdates(
    [btcUsdId],
    {
      parsed: true,
    },
    { signal },
  );
  return parseUpdate(response, Date.now());
}
export function priceAt(
  rows: readonly PriceTick[],
  asOf: number,
): PriceTick | null {
  let latest: PriceTick | null = null;
  for (const t of rows) {
    if (
      !time(asOf) ||
      !time(t.publishedAt) ||
      !time(t.receivedAt) ||
      Math.max(t.publishedAt, t.receivedAt) > asOf ||
      asOf - t.publishedAt > age ||
      !Number.isFinite(t.priceUsd) ||
      t.priceUsd <= 0 ||
      !Number.isFinite(t.confidenceUsd) ||
      t.confidenceUsd < 0
    )
      continue;
    if (
      !latest ||
      t.publishedAt > latest.publishedAt ||
      (t.publishedAt === latest.publishedAt && t.receivedAt > latest.receivedAt)
    )
      latest = t;
  }
  return latest;
}
function asTick(row: DataObservation): PriceTick[] {
  const { priceUsd, confidenceUsd } = row.value;
  if (
    row.subject !== 'global' ||
    row.kind !== 'tick' ||
    row.publishedAt === null ||
    typeof priceUsd !== 'number' ||
    typeof confidenceUsd !== 'number'
  )
    return [];
  return [
    {
      priceUsd,
      confidenceUsd,
      publishedAt: row.publishedAt,
      receivedAt: Math.max(row.observedAt, row.availableAt),
    },
  ];
}
const dataset: DataSet = {
  id: 'pyth-hermes.btcUsd',
  schemaVersion: 1,
  projectionVersion: 1,
  kind: 'features',
  subject: { kind: 'global' },
  observeOnly: true,
  discrete: true,
  lookbackMs: age,
  maxAgeMs: age,
  fields: {
    priceUsd: {
      scope: 'global',
      unit: 'USD',
      description: 'Pyth BTC/USD price',
    },
    confidenceUsd: {
      scope: 'global',
      unit: 'USD',
      description: 'Pyth confidence interval half-width',
    },
  },
  resources: {
    latest: {
      url: base + '/v2/updates/price/latest',
      auth: {
        header: 'Authorization',
        prefix: 'Bearer ',
        env: 'TRADEJS_DATA_PYTH_API_KEY',
      },
    },
  },
  parseParams(raw) {
    if (!record(raw) || Object.keys(raw).length)
      throw Error('BTC/USD takes no parameters');
    return {};
  },
  async *collect(q, io) {
    q.signal.throwIfAborted();
    if (
      q.operation !== 'sync' ||
      q.cursor !== null ||
      q.maxRequests < 1 ||
      q.subjects.length !== 1 ||
      q.subjects[0] !== 'global'
    )
      throw Error('Use data:sync with subject global and one request');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '',
      size = 0;
    for await (const chunk of io.read({
      resource: 'latest',
      query: { 'ids[]': btcUsdId, parsed: 'true' },
    })) {
      q.signal.throwIfAborted();
      size += chunk.length;
      if (size > 1_000_000) throw Error('Unexpected Hermes payload size');
      text += decoder.decode(chunk, { stream: true });
    }
    const { publishedAt, priceUsd, confidenceUsd, receivedAt } = parseUpdate(
      JSON.parse(text + decoder.decode()),
      Date.now(),
    );
    const included = publishedAt >= q.from && publishedAt < q.to;
    yield {
      complete: true,
      cursor: null,
      coverage: [],
      rows: included
        ? [
            {
              subject: 'global',
              kind: 'tick',
              eventAt: publishedAt,
              sequence: String(publishedAt),
              key: 'btc-usd-' + publishedAt,
              provenance: 'observed',
              publishedAt,
              availableAt: Math.max(receivedAt, publishedAt),
              value: { priceUsd, confidenceUsd },
            },
          ]
        : [],
    };
  },
  project({ rows, asOf }): DataProjection {
    const t = priceAt(rows.flatMap(asTick), asOf);
    if (!t) return { status: 'unavailable', values: {} };
    return {
      values: { priceUsd: t.priceUsd, confidenceUsd: t.confidenceUsd },
      periodEnd: t.publishedAt,
    };
  },
};
export const dataProviderEntries: DataProviderEntry[] = [
  { id: 'pyth-hermes', apiVersion: 1, datasets: [dataset] },
];
export default defineDataProviderPlugin({ dataProviderEntries });
