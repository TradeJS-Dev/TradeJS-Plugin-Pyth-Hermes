import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateDataProviderPlugin } from '@tradejs/core/config';
import plugin, {
  parseUpdate,
  priceAt,
  btcUsdId,
  fetchLatest,
} from '@tradejs/plugin-pyth-hermes';
const ds = plugin.dataProviderEntries[0].datasets[0];
const raw = {
  parsed: [
    {
      id: btcUsdId,
      price: { price: '5000025', expo: -2, conf: '125', publish_time: 10 },
    },
  ],
};
const tick = {
  publishedAt: 10000,
  receivedAt: 13000,
  priceUsd: 50000.25,
  confidenceUsd: 1.25,
};
test('validate host plugin shape, feed, decimals, freshness and arrival time', () => {
  validateDataProviderPlugin(plugin, '@tradejs/plugin-pyth-hermes');
  assert.deepEqual(parseUpdate(raw, 13000), tick);
  assert.equal(priceAt([tick], 12000), null);
  assert.equal(priceAt([tick], 13000), tick);
  assert.equal(priceAt([tick], 70001), null);
  assert.equal(priceAt([tick, { ...tick, publishedAt: 9000 }], 13000), tick);
  assert.equal(
    createRequire(import.meta.url)('@tradejs/plugin-pyth-hermes').btcUsdId,
    btcUsdId,
  );
  assert.throws(() => ds.parseParams({ feed: 'fake' }));
  for (const item of [
    { id: 'wrong' },
    { id: btcUsdId, price: { ...raw.parsed[0].price, expo: Infinity } },
    { id: btcUsdId, price: { ...raw.parsed[0].price, price: '1.2' } },
  ])
    assert.throws(() => parseUpdate({ parsed: [item] }, 13000));
});
test('host transport observes a tick, does not claim interval coverage and respects the read horizon', async () => {
  const q = {
    from: 9000,
    to: 11000,
    operation: 'sync',
    maxRequests: 1,
    subjects: ['global'],
    signal: new AbortController().signal,
    cursor: null,
    params: {},
  };
  const io = {
    async *read(request) {
      assert.equal(request.query['ids[]'], btcUsdId);
      const b = Buffer.from(JSON.stringify(raw));
      yield b.subarray(0, 14);
      yield b.subarray(14);
    },
  };
  const { value: page } = await ds.collect(q, io).next();
  assert.deepEqual(page.coverage, []);
  assert.equal(page.rows.length, 1);
  const row = { ...page.rows[0], observedAt: 13000, availableAt: 14000 };
  assert.equal(
    ds.project({ rows: [row], asOf: 13999 }, {}).status,
    'unavailable',
  );
  assert.equal(
    ds.project({ rows: [row], asOf: 14000 }, {}).values.priceUsd,
    50000.25,
  );
  assert.equal(
    (await ds.collect({ ...q, to: 10000 }, io).next()).value.rows.length,
    0,
  );
  await assert.rejects(
    ds.collect({ ...q, operation: 'backfill' }, io).next(),
    /sync/,
  );
});
test('SDK sends a bearer header and parses a real-shaped HTTP response offline', async (t) => {
  const old = process.env.TRADEJS_DATA_PYTH_API_KEY;
  t.after(() => {
    if (old == null) delete process.env.TRADEJS_DATA_PYTH_API_KEY;
    else process.env.TRADEJS_DATA_PYTH_API_KEY = old;
  });
  delete process.env.TRADEJS_DATA_PYTH_API_KEY;
  await assert.rejects(fetchLatest(), /TRADEJS_DATA/);
  process.env.TRADEJS_DATA_PYTH_API_KEY = 'fixture';
  const update = { ...raw, binary: { encoding: 'hex', data: [] } };
  update.parsed = raw.parsed.map((x) => ({
    ...x,
    ema_price: x.price,
    metadata: {},
  }));
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(new URL(url).pathname, '/hermes/v2/updates/price/latest');
    assert.equal(
      new Headers(options.headers).get('authorization'),
      'Bearer fixture',
    );
    return Response.json(update);
  });
  assert.equal((await fetchLatest()).priceUsd, 50000.25);
});
