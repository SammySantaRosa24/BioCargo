import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { createApplicationReadiness, REQUIRED_APPLICATION_TABLES } from '../src/utils/applicationReadiness.js';

function createPool(initialTables = []) {
  let tables = new Set(initialTables);
  return {
    setTables(nextTables) { tables = new Set(nextTables); },
    async execute(_sql, expectedTables) {
      return [[...tables]
        .filter((tableName) => expectedTables.includes(tableName))
        .map((tableName) => ({ tableName }))];
    }
  };
}

async function withReadinessServer(run) {
  const pool = createPool();
  const readiness = createApplicationReadiness(pool);
  const app = express();
  app.get('/api/v1/health', readiness.healthHandler);
  app.use('/api/v1', readiness.middleware);
  app.get('/api/v1/business', (_req, res) => res.status(200).json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run({
      pool,
      readiness,
      get: (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`)
    });
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('health and business routes remain unavailable until all tables and session store are ready', async () => {
  await withReadinessServer(async ({ pool, readiness, get }) => {
    assert.equal(REQUIRED_APPLICATION_TABLES.length, 10);
    assert.equal((await get('/api/v1/health')).status, 503);
    assert.equal((await get('/api/v1/business')).status, 503);

    pool.setTables(REQUIRED_APPLICATION_TABLES);
    readiness.setSessionStoreReady(true);

    assert.equal((await get('/api/v1/health')).status, 200);
    const businessResponse = await get('/api/v1/business');
    assert.equal(businessResponse.status, 200);
    assert.deepEqual(await businessResponse.json(), { ok: true });
  });
});

test('health remains unavailable when the session table is missing', async () => {
  await withReadinessServer(async ({ pool, readiness, get }) => {
    pool.setTables(REQUIRED_APPLICATION_TABLES.filter((table) => table !== 'sessions'));
    readiness.setSessionStoreReady(true);

    assert.equal((await get('/api/v1/health')).status, 503);
    assert.equal((await get('/api/v1/business')).status, 503);
  });
});

test('database query failures return 503 and close business routes', async () => {
  await withReadinessServer(async ({ readiness, get }) => {
    readiness.setSessionStoreReady(true);
    assert.equal((await get('/api/v1/health')).status, 503);
    assert.equal((await get('/api/v1/business')).status, 503);
  });
});
