import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HttpError } from 'grammy';
import { describeStartupError, withoutSecrets } from './errors.js';

const TOKEN = '1234567890:AAHabcdefghijklmnopqrstuvwxyz0123456';

test('bot token in Telegram request URL is masked', () => {
  const text = `request to https://api.telegram.org/bot${TOKEN}/setMyCommands failed`;
  assert.equal(withoutSecrets(text), 'request to https://api.telegram.org/bot<token hidden>/setMyCommands failed');
  assert.equal(withoutSecrets(`botBOT_TOKEN=${TOKEN}/getMe`), 'botBOT_TOKEN=<token hidden>/getMe');
});

test('Telegram network failure on startup returns readable reason, error code, and hint without token', () => {
  const cause = Object.assign(new Error(`request to https://api.telegram.org/bot${TOKEN}/getMe failed`), { code: 'ETIMEDOUT' });
  const message = describeStartupError(new HttpError(`Network request for 'getMe' failed!`, cause));
  assert.match(message, /cannot reach Telegram API \(ETIMEDOUT\)/);
  assert.match(message, /curl -sS -m 10 https:\/\/api\.telegram\.org/);
  assert.ok(!message.includes(TOKEN));
});
