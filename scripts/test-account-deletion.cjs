const assert = require('node:assert/strict');
const { removeLocalAccount, deleteAccount } = require('./selah-account-deletion.js');

function storage(values) {
  const map = new Map(Object.entries(values));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i],
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k)
  };
}

(async () => {
  let calls = 0;
  const request = async (path, options) => {
    calls++;
    assert.equal(path, '/account/delete');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { confirmation: 'DELETE', currentPassword: 'synthetic' });
    return { ok: true, deleted: true };
  };
  await assert.rejects(deleteAccount(request, ''));
  assert.equal(calls, 0);
  await assert.rejects(deleteAccount(async () => ({ ok: true }), 'DELETE', 'synthetic'));
  await assert.rejects(deleteAccount(async () => { throw Error('offline'); }, 'DELETE', 'synthetic'));
  await assert.rejects(deleteAccount(request, 'DELETE'));
  await deleteAccount(request, 'DELETE', 'synthetic');
  const local = storage({
    'selah.accounts.v1': JSON.stringify({ alice: { owner: 'alice' }, bob: { owner: 'bob' }, '@local': { text: 'guest' } }),
    'selah.v1': JSON.stringify({ owner: 'alice' }),
    'selah.draft.backup.a': JSON.stringify({ owner: 'alice' }),
    'selah.draft.backup.b': JSON.stringify({ owner: 'bob' })
  });
  removeLocalAccount(local, 'alice');
  assert.deepEqual(JSON.parse(local.getItem('selah.accounts.v1')), { bob: { owner: 'bob' }, '@local': { text: 'guest' } });
  assert.deepEqual(JSON.parse(local.getItem('selah.v1')), { text: 'guest' });
  assert.equal(local.getItem('selah.draft.backup.a'), null);
  assert.ok(local.getItem('selah.draft.backup.b'));
  console.log('PASS: explicit confirmation, server acknowledgement and account-scoped local cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
