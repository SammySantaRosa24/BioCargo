import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolvePrivateStoragePath } from '../src/utils/storagePaths.js';

function withEnvironment(values, run) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value == null) delete process.env[key];
    else process.env[key] = value;
  }
  try { run(); }
  finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('uses the shared uploads root when no specific path is set', () => {
  withEnvironment({ UPLOADS_DIR: 'C:/biocargo-data', DRIVER_PHOTO_STORAGE_DIR: null }, () => {
    assert.equal(resolvePrivateStoragePath('driver-photos', 'DRIVER_PHOTO_STORAGE_DIR'), path.resolve('C:/biocargo-data', 'driver-photos'));
  });
});

test('specific storage settings take precedence over the shared uploads root', () => {
  withEnvironment({ UPLOADS_DIR: 'C:/biocargo-data', DELIVERY_PROOF_STORAGE_DIR: 'D:/proofs' }, () => {
    assert.equal(resolvePrivateStoragePath('delivery-proofs', 'DELIVERY_PROOF_STORAGE_DIR'), path.resolve('D:/proofs'));
  });
});

test('retains the existing backend storage paths by default', () => {
  withEnvironment({ UPLOADS_DIR: null, DRIVER_PHOTO_STORAGE_DIR: null }, () => {
    assert.equal(
      resolvePrivateStoragePath('driver-photos', 'DRIVER_PHOTO_STORAGE_DIR'),
      path.resolve('storage/private/driver-photos')
    );
  });
});
