import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCallback, encodeCallback, optionCallbackBytes, type CallbackEvent } from './callbackData.js';

// P40: reversible transformation is verified with a round-trip test
test('decode(encode(x)) == x for options and all actions', () => {
  const events: CallbackEvent[] = [
    { kind: 'callback', stepId: 'prod_features', optionId: 'search' },
    { kind: 'callback', stepId: 'prod_features', action: 'done' },
    { kind: 'callback', stepId: 'prod_features', action: 'back' },
    { kind: 'callback', stepId: 'prod_features', action: 'home' },
    { kind: 'callback', stepId: 'final_name', action: 'cancel_input' },
  ];
  for (const event of events) {
    assert.deepEqual(decodeCallback(encodeCallback(event)), { ok: true, value: event });
  }
});

test('malformed and foreign callback_data are rejected with a result', () => {
  for (const data of ['', 'x', 'o:step', 'o:step:opt:extra', 'z:step', 'd:step:opt', 'o:Step:opt']) {
    assert.equal(decodeCallback(data).ok, false, data);
  }
});

test('length is measured in bytes', () => {
  assert.equal(optionCallbackBytes('ab', 'cd'), 'o:ab:cd'.length);
});
