import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPortal, view, TEAM, asClient } from '../public/engine.js';
import { factsFor } from '../public/ai-rules.js';

test('internal notes and other clients never reach the AI', () => {
  const S = newPortal();
  for (const [role, forClient] of [[asClient('northwind'), true], [TEAM, false]]) {
    const text = JSON.stringify(factsFor(view(S, role, 'northwind'), forClient));
    assert.ok(!text.includes('prefers short emails'));
    assert.ok(!text.includes('Harbor'));
  }
});
