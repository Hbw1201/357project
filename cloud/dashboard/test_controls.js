// Run with Node's built-in test runner. No browser, network or board required.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');

const controls = readFileSync(join(__dirname, 'controls.js'), 'utf8');

test('a failed switch restores the saved address and waits for fresh status', async () => {
  const address = {value: '192.168.1.11'};
  const requests = [];
  let notice;
  const page = {
    host: '192.168.1.10', board: {mode: 2, pump: 0}, rehearsal: false, pollVersion: 0,
    $: id => { assert.equal(id, 'host'); return address; },
    say: en => en,
    getJSON: async url => { requests.push(url); throw Error('offline'); },
    notify: msg => { notice = msg; },
  };
  runInNewContext(controls + '\nupdateControls = render = () => {}; showNotice = notify;', page);
  await page.send('host', {host: address.value});
  assert.equal(address.value, '192.168.1.10');
  assert.ok(notice.includes(address.value));
  assert.equal(page.board, null);
  await page.send('pump', {on: 1});
  assert.deepEqual(requests, ['/local/host']);
});
