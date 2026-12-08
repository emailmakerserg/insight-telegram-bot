import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEnv } from './env.js';

// Matches @BotFather token format; dummy value
const TOKEN = `1234567890:${'A'.repeat(35)}`;

test('minimal configuration: manager defaults to admin', () => {
  const result = parseEnv({ BOT_TOKEN: TOKEN, ADMIN_CHAT_ID: '42' });
  assert.ok(result.ok);
  assert.equal(result.value.managerChatId, 42);
});

test('negative manager group chat_id is accepted', () => {
  const result = parseEnv({ BOT_TOKEN: TOKEN, ADMIN_CHAT_ID: '42', MANAGER_CHAT_ID: '-1001234567890' });
  assert.ok(result.ok);
  assert.equal(result.value.managerChatId, -1001234567890);
});

test('missing token and non-numeric chat_id return a single error listing all issues', () => {
  const result = parseEnv({ ADMIN_CHAT_ID: 'boss' });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.code, 'ENV_INVALID');
    assert.match(result.detail, /BOT_TOKEN/);
    assert.match(result.detail, /ADMIN_CHAT_ID/);
  }
});

test('Apps Script URL requires a webhook secret', () => {
  const result = parseEnv({
    BOT_TOKEN: TOKEN,
    ADMIN_CHAT_ID: '42',
    GOOGLE_SCRIPT_WEBAPP_URL: 'https://script.google.com/macros/s/x/exec',
  });
  assert.equal(result.ok, false);
});

test('BOT_TOKEN with duplicated variable name produces a clear error without leaking the token', () => {
  const token = '1234567890:AAHabcdefghijklmnopqrstuvwxyz0123456';
  const result = parseEnv({ BOT_TOKEN: `BOT_TOKEN=${token}`, ADMIN_CHAT_ID: '42' });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.detail, /value contains the variable name/);
    assert.ok(!result.detail.includes(token));
  }
});

test('TELEGRAM_API_ROOT is an optional Bot API proxy URL and requires https', () => {
  const ok = parseEnv({ BOT_TOKEN: TOKEN, ADMIN_CHAT_ID: '42', TELEGRAM_API_ROOT: 'https://tg.example.com/' });
  assert.ok(ok.ok);
  assert.equal(ok.value.telegramApiRoot, 'https://tg.example.com');
  const bad = parseEnv({ BOT_TOKEN: TOKEN, ADMIN_CHAT_ID: '42', TELEGRAM_API_ROOT: 'http://tg.example.com' });
  assert.equal(bad.ok, false);
});
