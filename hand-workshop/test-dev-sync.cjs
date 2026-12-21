'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { entries, sync } = require('./dev-sync.cjs');

const target = fs.mkdtempSync(path.join(os.tmpdir(), 'selah-hand-sync-'));
try {
  fs.writeFileSync(path.join(target, 'training-data.json'), 'keep');
  assert.equal(sync(target, true).length, entries.length, 'empty runtime reports every source file');
  sync(target);
  assert.equal(sync(target, true).length, 0, 'sync copies the source set');
  fs.writeFileSync(path.join(target, 'training-data.json'), 'keep');
  assert.deepEqual(sync(target, true).length, 0, 'sync is idempotent');
  assert.equal(fs.readFileSync(path.join(target, 'training-data.json'), 'utf8'), 'keep', 'user data is untouched');
  console.log(`Hand Workshop sync check passed (${entries.length} files; runtime data preserved).`);
} finally {
  fs.rmSync(target, { recursive: true, force: true });
}
