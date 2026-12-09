import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { hasRequiredLegalAcknowledgement, LEGAL_DOCUMENTS, recordLegalAcknowledgements } from '../src/utils/legalAcceptance.js';

test('legal acknowledgement accepts only the required affirmative checkbox value', () => {
  assert.equal(hasRequiredLegalAcknowledgement(true), true);
  assert.equal(hasRequiredLegalAcknowledgement('true'), true);
  for (const value of [false, 'false', 'yes', 1, undefined, null]) {
    assert.equal(hasRequiredLegalAcknowledgement(value), false);
  }
});

test('records terms acceptance and privacy notice separately using server-owned versions', async () => {
  const statements = [];
  const connection = {
    async execute(sql, values) { statements.push({ sql, values }); return [{ affectedRows: 1 }]; }
  };

  await recordLegalAcknowledgements(connection, 42, 'MOTORISTA');

  assert.equal(statements.length, 2);
  assert.deepEqual(statements.map(({ values }) => values), [
    [42, 'MOTORISTA', 'TERMOS_DE_USO', 'ACEITE', '1.0'],
    [42, 'MOTORISTA', 'POLITICA_DE_PRIVACIDADE', 'CIENCIA', '1.0'],
  ]);
  assert.ok(statements.every(({ sql }) => !/aceito_em/i.test(sql)));
  assert.deepEqual(LEGAL_DOCUMENTS.map(({ version }) => version), ['1.0', '1.0']);
});

test('migration is additive, supplies the server timestamp and blocks record updates and deletion', async () => {
  const migration = await readFile(new URL('../../database/migrations/20261208_001_create_legal_acceptance.sql', import.meta.url), 'utf8');
  assert.match(migration, /CREATE TABLE aceite_documento/);
  assert.match(migration, /DEFAULT CURRENT_TIMESTAMP\(6\)/);
  assert.match(migration, /CREATE TRIGGER trg_aceite_documento_no_update/);
  assert.match(migration, /CREATE TRIGGER trg_aceite_documento_no_delete/);
  assert.match(migration, /POLITICA_DE_PRIVACIDADE' AND natureza_registro = 'CIENCIA'/);
  assert.doesNotMatch(migration, /\b(DROP|TRUNCATE)\b/i);
  assert.doesNotMatch(migration, /\b(UPDATE|DELETE)\s+aceite_documento\b/i);
});
