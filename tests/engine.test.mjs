import test from 'node:test';
import assert from 'node:assert/strict';
import { newPortal, open, view, act, attention, stageClear, unread, canOpen, runStep, SCENARIOS, TEAM, asClient } from '../public/engine.js';

const NW = asClient('northwind'), HB = asClient('harbor');
const snapshot = (s, id) => JSON.stringify(s.clients[id]);

test('a client can only open their own workspace, and a blocked attempt is recorded for the team', () => {
  const s = newPortal();
  assert.equal(open(s, NW, 'northwind').ok, true);
  const denied = open(s, NW, 'harbor');
  assert.equal(denied.ok, false); assert.match(denied.reason, /only see your own workspace/);
  assert.equal(canOpen(NW, 'harbor'), false); assert.equal(canOpen(TEAM, 'harbor'), true);
  const audit = view(s, TEAM, 'northwind').activity.filter((e) => e.kind === 'alert');
  assert.match(audit[0].text, /Northwind Studio tried to open the Harbor & Co workspace/);
  assert.equal(view(s, NW, 'northwind').activity.some((e) => e.kind === 'alert'), false, 'clients never see the audit lines');
});

test('acting in another client\'s workspace is refused and changes nothing', () => {
  const s = newPortal(); const before = snapshot(s, 'harbor');
  for (const [a, p] of [['approve', { id: 'ap4' }], ['pay', { id: 'INV-2007' }], ['message', { text: 'hi' }], ['upload', { name: 'x.pdf' }]]) assert.equal(act(s, NW, 'harbor', a, p).ok, false, a);
  assert.equal(snapshot(s, 'harbor'), before);
});

test('internal notes and internal log lines are never in a client view', () => {
  const s = newPortal(); act(s, TEAM, 'northwind', 'note', { text: 'Do not offer a discount.' });
  const client = view(s, NW, 'northwind'); const team = view(s, TEAM, 'northwind');
  assert.equal(client.notes, undefined);
  assert.equal(JSON.stringify(client).includes('discount'), false);
  assert.equal(team.notes[0].text, 'Do not offer a discount.');
  assert.equal(client.activity.some((e) => e.internal), false);
  assert.equal(team.activity.some((e) => e.internal), true);
});

test('workspaces are isolated: acting for one client leaves the other untouched', () => {
  const s = newPortal(); const hb = snapshot(s, 'harbor');
  act(s, NW, 'northwind', 'approve', { id: 'ap2' }); act(s, NW, 'northwind', 'pay', { id: 'INV-1043' }); act(s, NW, 'northwind', 'message', { text: 'Hello' });
  assert.equal(snapshot(s, 'harbor'), hb);
  assert.equal(view(s, HB, 'harbor').notifications.length, 1, 'Harbor was not notified about Northwind');
});

test('the stage only moves once every approval in it is done', () => {
  const s = newPortal();
  assert.equal(stageClear(s.clients.northwind), false);
  const early = act(s, TEAM, 'northwind', 'advance'); assert.equal(early.ok, false); assert.match(early.reason, /2 approvals are still open in Review/);
  act(s, NW, 'northwind', 'approve', { id: 'ap2' });
  assert.match(act(s, TEAM, 'northwind', 'advance').reason, /1 approval is still open/);
  act(s, NW, 'northwind', 'approve', { id: 'ap3' });
  assert.equal(stageClear(s.clients.northwind), true);
  assert.ok(attention(s, TEAM, 'northwind').some((i) => i.kind === 'advance'));
  assert.equal(act(s, TEAM, 'northwind', 'advance').ok, true);
  assert.equal(s.clients.northwind.stages[s.clients.northwind.current], 'Launch');
  assert.match(act(s, TEAM, 'northwind', 'advance').reason, /final stage/);
  assert.match(view(s, NW, 'northwind').notifications[0].text, /now in Launch/);
});

test('only the client can approve or pay, and only the team can advance, add notes or send approvals', () => {
  const s = newPortal();
  assert.equal(act(s, TEAM, 'northwind', 'approve', { id: 'ap2' }).ok, false);
  assert.equal(act(s, TEAM, 'northwind', 'pay', { id: 'INV-1043' }).ok, false);
  assert.equal(act(s, NW, 'northwind', 'advance').ok, false);
  assert.equal(act(s, NW, 'northwind', 'note', { text: 'hello' }).ok, false);
  assert.equal(act(s, NW, 'northwind', 'sendForApproval', { title: 'Sneaky item' }).ok, false);
  assert.equal(s.clients.northwind.approvals.find((a) => a.id === 'ap2').status, 'pending');
  assert.equal(s.clients.northwind.invoices[1].status, 'due');
});

test('requesting changes needs a note, and a revised version replaces the old item', () => {
  const s = newPortal();
  assert.equal(act(s, HB, 'harbor', 'requestChanges', { id: 'ap4', note: '' }).ok, false);
  assert.equal(act(s, HB, 'harbor', 'requestChanges', { id: 'ap4', note: 'Darker blue please' }).ok, true);
  assert.equal(act(s, HB, 'harbor', 'approve', { id: 'ap4' }).ok, false, 'already answered');
  assert.ok(attention(s, TEAM, 'harbor').some((i) => i.kind === 'changes'));
  assert.equal(act(s, TEAM, 'harbor', 'sendForApproval', { title: 'Logo concept B v2', replaces: 'ap99' }).ok, false);
  assert.equal(act(s, TEAM, 'harbor', 'sendForApproval', { title: 'Logo concept B v2', replaces: 'ap4' }).ok, true);
  const open2 = view(s, HB, 'harbor').approvals.filter((a) => !a.superseded && a.status === 'pending');
  assert.equal(open2.length, 1);
  act(s, HB, 'harbor', 'approve', { id: open2[0].id });
  assert.equal(stageClear(s.clients.harbor), true, 'the replaced item no longer blocks the stage');
});

test('paying an invoice records a receipt once, notifies the team and cannot be repeated', () => {
  const s = newPortal();
  const r = act(s, NW, 'northwind', 'pay', { id: 'INV-1043' });
  assert.equal(r.ok, true); assert.match(r.message, /nothing was charged/i);
  const inv = s.clients.northwind.invoices[1]; assert.equal(inv.status, 'paid'); assert.equal(inv.receipt, 'RCT-1043');
  assert.equal(act(s, NW, 'northwind', 'pay', { id: 'INV-1043' }).ok, false);
  assert.equal(act(s, NW, 'northwind', 'pay', { id: 'INV-1042' }).ok, false, 'already paid in the seed data');
  assert.match(s.notifs.team[0].text, /Northwind Studio paid INV-1043 \(\$3,600\)/);
  assert.equal(attention(s, NW, 'northwind').some((i) => i.kind === 'invoice'), false);
});

test('file checks reject unsafe or odd file names and accept normal ones', () => {
  const s = newPortal(); const before = s.clients.northwind.docs.length;
  for (const name of ['setup.exe', 'run.js', 'noextension', '../../etc/passwd.pdf', '', 'a'.repeat(70) + '.pdf', 'photos.zip']) assert.equal(act(s, NW, 'northwind', 'upload', { name }).ok, false, name);
  assert.equal(s.clients.northwind.docs.length, before);
  assert.equal(act(s, NW, 'northwind', 'upload', { name: 'Brief-answers.pdf' }).ok, true);
  assert.equal(s.clients.northwind.docs[0].name, 'Brief-answers.pdf'); assert.equal(s.clients.northwind.docs[0].by, 'client');
});

test('messages are trimmed, must not be empty and are length limited', () => {
  const s = newPortal();
  assert.equal(act(s, NW, 'northwind', 'message', { text: '   ' }).ok, false);
  assert.equal(act(s, NW, 'northwind', 'message', { text: 'x'.repeat(501) }).ok, false);
  act(s, NW, 'northwind', 'message', { text: '  Looks great  ' });
  assert.equal(s.clients.northwind.messages.at(-1).text, 'Looks great');
});

test('notifications go to the other side only, and can be marked read', () => {
  const s = newPortal();
  assert.equal(unread(s, NW, 'northwind'), 2); assert.equal(unread(s, TEAM, 'northwind'), 0);
  act(s, NW, 'northwind', 'message', { text: 'Question' });
  assert.equal(unread(s, TEAM, 'northwind'), 1); assert.equal(unread(s, NW, 'northwind'), 2);
  act(s, TEAM, 'northwind', 'message', { text: 'Answer' });
  assert.equal(unread(s, NW, 'northwind'), 3);
  act(s, NW, 'northwind', 'markRead'); assert.equal(unread(s, NW, 'northwind'), 0);
});

test('what needs attention is listed for the client and for the team', () => {
  const s = newPortal();
  const c = attention(s, NW, 'northwind').map((i) => i.text);
  assert.deepEqual(c.filter((t) => t.startsWith('Approve')).length, 2);
  assert.ok(c.some((t) => /INV-1043/.test(t)));
  const t = attention(s, TEAM, 'northwind').map((i) => i.text);
  assert.ok(t.some((x) => /Waiting on Northwind Studio: Homepage design v2/.test(x)));
});

test('every guided walk-through runs and ends as described', () => {
  for (const sc of SCENARIOS) {
    const s = newPortal();
    for (const step of sc.steps) {
      const r = runStep(s, step);
      assert.equal(r.ok, !step.expectFail, `${sc.id}: ${step.caption} -> ${r.reason || r.message}`);
    }
  }
  const s = newPortal(); for (const step of SCENARIOS[0].steps) runStep(s, step);
  assert.equal(s.clients.northwind.stages[s.clients.northwind.current], 'Launch');
  const p = newPortal(); for (const step of SCENARIOS[2].steps) runStep(p, step);
  assert.equal(p.clients.northwind.invoices[1].status, 'paid');
});
