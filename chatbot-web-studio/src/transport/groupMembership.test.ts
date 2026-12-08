import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupIdNotice } from './groupMembership.js';

test('owner adds bot to a group — bot reports its ID and .env instructions', () => {
  const text = groupIdNotice(-1001234567890, 42);
  assert.match(text, /This group's ID: -1001234567890/);
  assert.match(text, /MANAGER_CHAT_ID=-1001234567890/);
  assert.match(text, /systemctl restart studio-bot/);
});

test('group is already configured as the leads chat — bot confirms it', () => {
  assert.equal(groupIdNotice(-100777, -100777), 'Bot is in the group. Leads are already being delivered here (MANAGER_CHAT_ID=-100777).');
});
