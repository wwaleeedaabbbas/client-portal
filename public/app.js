import { AGENCY, TEAM, asClient, newPortal, view, act, open, unread, money, ALLOWED_EXT, SCENARIOS, runStep } from './engine.js';
import { aiStatus, aiCall } from './ai-client.js';
import { factsFor, textOf } from './ai-rules.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// tiny DOM builder: text always goes in as text, never as HTML
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e;
};

const COLOURS = [['#c62828', '#fdecec', 'Red'], ['#1f5fbf', '#e8f0fc', 'Blue'], ['#1f7a5a', '#e5f4ee', 'Green']];
let S = newPortal(), viewer = 'northwind', teamWs = 'northwind', tab = 'overview', toast = null, popOpen = false, accent = 0;
let token = 0, drafts = {}, focusKey = null, revising = null;
const roleObj = () => (viewer === 'team' ? TEAM : asClient(viewer));
const wsId = () => (viewer === 'team' ? teamWs : viewer);
const NAMES = { northwind: 'Northwind Studio', harbor: 'Harbor & Co', team: AGENCY + ' team' };

// ---- left column
function renderControls() {
  const roles = $('roles'); roles.replaceChildren(
    ...[['northwind', 'Client', 'Maya Chen, Northwind Studio'], ['harbor', 'Client', 'Amira Saleh, Harbor & Co'], ['team', 'Team', AGENCY]].map(([id, kind, sub]) =>
      h('button', { type: 'button', class: 'pxd-role', 'aria-pressed': String(viewer === id), onclick: () => { stopWalk(); viewer = id; tab = 'overview'; toast = null; popOpen = false; render(); } },
        h('strong', null, kind === 'Team' ? 'Team member' : 'Client'), h('span', null, sub))));
  $('ws-pick').hidden = viewer !== 'team';
  const sel = $('ws-select'); sel.replaceChildren(...Object.values(S.clients).map((c) => h('option', { value: c.id, selected: c.id === teamWs }, c.name)));
  $('role-note').textContent = viewer === 'team' ? 'The team can open every client workspace, add internal notes and move stages. It cannot approve or pay for a client.'
    : 'A client sees only their own workspace. Internal notes and the audit trail stay hidden.';
  $('swatches').replaceChildren(...COLOURS.map(([c, , name], i) => h('button', { type: 'button', class: 'pxd-sw', style: `background:${c}`, 'aria-label': name + ' brand colour', 'aria-pressed': String(accent === i), onclick: () => { accent = i; render(); } })));
  $('scenarios').replaceChildren(...SCENARIOS.map((sc) => h('button', { type: 'button', class: 'pxd-record', onclick: () => walk(sc) }, h('strong', null, sc.title), h('span', null, sc.blurb))));
}

// ---- the portal
function render() {
  const role = roleObj(), id = wsId(), c = view(S, role, id), isTeam = viewer === 'team';
  const portal = $('portal'); portal.style.setProperty('--accent', COLOURS[accent][0]); portal.style.setProperty('--accent-soft', COLOURS[accent][1]);
  const unreadN = unread(S, role, id), openApprovals = c.approvals.filter((a) => !a.superseded && a.status === 'pending').length;
  const tabs = [['overview', 'Overview'], ['approvals', 'Approvals', openApprovals], ['documents', 'Documents'], ['messages', 'Messages'], ['invoices', 'Invoices'], ['activity', 'Activity']];
  if (isTeam) tabs.push(['notes', 'Internal notes']);
  if (!tabs.some(([k]) => k === tab)) tab = 'overview';

  portal.replaceChildren(...[
    h('div', { class: 'pt-top' },
      h('div', { class: 'pt-logo', 'aria-hidden': 'true' }, 'B'),
      h('div', { class: 'pt-brand' }, h('strong', null, AGENCY), h('span', null, 'Client portal')),
      h('span', { class: 'pt-ai', style: 'font-size:12px;font-weight:600;padding:3px 9px;border-radius:99px;border:1px solid currentColor' }, AI.live ? `AI on · ${AI.label}` : 'AI off · built-in rules'),
      h('div', { class: 'pt-user' }, isTeam ? 'Team member' : c.contact, h('br'), isTeam ? 'Viewing ' + c.name : 'Client · ' + c.name),
      h('div', { class: 'pt-notifs' },
        h('button', { type: 'button', class: 'pt-bell', 'aria-label': `Notifications, ${unreadN} unread`, 'aria-expanded': String(popOpen), onclick: () => { popOpen = !popOpen; if (!popOpen) act(S, role, id, 'markRead'); render(); } },
          bellIcon(), unreadN ? h('span', { class: 'pt-badge' }, unreadN) : null),
        popOpen ? h('div', { class: 'pt-pop', role: 'region', 'aria-label': 'Notifications' }, h('h4', null, 'Notifications'),
          c.notifications.length ? h('ul', null, c.notifications.slice(0, 8).map((n) => h('li', { class: n.unread ? 'unread' : '' }, n.unread ? h('span', { class: 'pt-dot' }) : null, n.text))) : h('p', { class: 'pt-empty' }, 'Nothing new.')) : null)),
    h('div', { class: 'pt-head' }, h('h2', null, c.project), h('p', null, `${c.name} · Stage ${c.current + 1} of ${c.stages.length}: ${c.stages[c.current]}`)),
    h('div', { class: 'pt-stages', role: 'list', 'aria-label': 'Project stages' }, c.stages.map((s, i) =>
      h('div', { class: 'pt-st ' + (i < c.current ? 'done' : i === c.current ? 'cur' : ''), role: 'listitem', 'aria-current': i === c.current ? 'step' : null }, h('i', null, i < c.current ? '✓' : i + 1), s))),
    h('div', { class: 'pt-tabs', role: 'tablist' }, tabs.map(([k, label, n]) =>
      h('button', { type: 'button', class: 'pt-tab', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; toast = null; render(); } }, label, n ? h('em', null, n) : null))),
    toast ? h('div', { class: 'pt-toast ' + (toast.ok ? 'ok' : 'bad'), role: 'status' }, toast.text) : null,
    h('div', { class: 'pt-body', role: 'tabpanel' }, panel(c, isTeam, id))].filter(Boolean));
  renderControls();
  if (focusKey) { const el = document.querySelector(`[data-key="${focusKey}"]`); if (el) { el.focus(); const n = el.value.length; el.setSelectionRange?.(n, n); } }
}

function bellIcon() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '20'); s.setAttribute('height', '20'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2 2 0 0 0 4 0'); s.append(p); return s;
}

// a text field that keeps what you typed across re-renders
function field(key, props, tag = 'input') {
  const el = h(tag, { ...props, 'data-key': key, oninput: (e) => { drafts[key] = e.target.value; focusKey = key; }, onfocus: () => { focusKey = key; }, onblur: () => { if (focusKey === key) focusKey = null; } });
  el.value = drafts[key] || '';
  return el;
}
function submit(key, action, payloadOf, after) {
  const v = (drafts[key] || '').trim(); const r = act(S, roleObj(), wsId(), action, payloadOf(v));
  toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) { drafts[key] = ''; after?.(); } render();
}
function doAct(action, payload, after) {
  const r = act(S, roleObj(), wsId(), action, payload); toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) after?.(); render();
}
let AI = { live: false }, asked = {}, drafting = false;
async function askPortal() {
  const id = wsId(), who = viewer, q = (drafts.ask || '').trim(); if (!q) return;
  const key = who + ':' + id; asked[key] = { q, busy: true }; drafts.ask = ''; render();
  try { const r = await aiCall({ task: 'ask', q, facts: factsFor(view(S, roleObj(), id), who !== 'team') }); asked[key] = { q, a: textOf(r.result.answer, 500) || 'No answer.', by: r.provider }; }
  catch { asked[key] = { q, a: 'The AI is not available just now. Send the team a message instead.' }; }
  render();
}
async function draftReply() {
  const id = teamWs; drafting = true; render();
  try { const r = await aiCall({ task: 'reply', facts: factsFor(view(S, TEAM, id), false) }); if (teamWs === id && viewer === 'team') { drafts.msg = textOf(r.result.draft, 500); toast = { ok: true, message: '', text: 'Draft ready. Check it, edit it, then press Send.' }; } }
  catch { toast = { ok: false, text: 'The AI is not available just now.' }; }
  drafting = false; render();
}
function askCard() {
  if (!AI.live) return null; const x = asked[viewer + ':' + wsId()];
  return h('div', { class: 'pt-card' }, h('h3', null, 'Ask about this project'),
    h('div', { class: 'pt-form' }, field('ask', { type: 'text', placeholder: 'e.g. What do you need from me?', maxlength: 200, 'aria-label': 'Question about this project' }), h('button', { type: 'button', class: 'pt-btn', onclick: askPortal }, 'Ask')),
    x ? h('p', { role: 'status' }, h('strong', null, x.q), h('br'), x.busy ? 'Thinking…' : x.a) : null,
    h('p', { class: 'pt-hint' }, 'The AI only sees what this view shows.'));
}
const chip = (status) => h('span', { class: 'pt-chip ' + status }, { pending: 'Waiting for approval', approved: 'Approved', changes: 'Changes requested', paid: 'Paid', due: 'Payment due', team: 'Team' }[status] || status);

function panel(c, isTeam, id) {
  if (tab === 'overview') {
    const items = c.attention;
    return [
      h('div', { class: 'pt-card pt-attn' }, h('h3', null, isTeam ? 'Needs the team' : 'Needs you'),
        items.length ? items.map((i) => h('button', { type: 'button', onclick: () => { tab = i.tab; toast = null; render(); } }, i.text)) : h('p', { class: 'pt-empty' }, 'All clear. Nothing needs attention.')),
      isTeam ? h('div', { class: 'pt-card' }, h('h3', null, 'Project stage'),
        h('p', { class: 'pt-hint', style: 'margin:0 0 10px' }, c.stageClear && c.current < c.stages.length - 1 ? `All ${c.stages[c.current]} approvals are done.` : `Stage can move when every ${c.stages[c.current]} approval is done.`),
        h('button', { type: 'button', class: 'pt-btn', onclick: () => doAct('advance', {}) }, c.current < c.stages.length - 1 ? `Move to ${c.stages[c.current + 1]}` : 'Final stage reached')) : null,
      askCard(),
      h('div', { class: 'pt-card' }, h('h3', null, 'Latest activity'), logList(c.activity.filter((e) => e.kind !== 'alert' || isTeam).slice(0, 4), isTeam)),
      !isTeam ? h('div', { class: 'pt-other' }, h('button', { type: 'button', class: 'pt-btn ghost', onclick: () => { const other = id === 'northwind' ? 'harbor' : 'northwind'; const r = open(S, roleObj(), other); toast = { ok: r.ok, text: r.reason || 'Opened.' }; render(); } }, `Try opening another client's workspace`)) : null,
    ];
  }
  if (tab === 'approvals') {
    const list = c.approvals.filter((a) => !a.superseded);
    return [
      list.length ? list.map((a) => h('div', { class: 'pt-row' },
        h('div', { class: 'grow' }, h('strong', null, a.title), h('small', null, `${c.stages[a.stage]} stage`), a.note ? h('small', { style: 'display:block;color:#8d2323' }, `“${a.note}”`) : null),
        chip(a.status),
        !isTeam && a.status === 'pending' ? [h('button', { type: 'button', class: 'pt-btn', onclick: () => doAct('approve', { id: a.id }) }, 'Approve'),
          h('button', { type: 'button', class: 'pt-btn ghost', onclick: () => { revising = revising === a.id ? null : a.id; render(); } }, 'Request changes')] : null,
        isTeam && a.status === 'changes' ? h('button', { type: 'button', class: 'pt-btn', onclick: () => doAct('sendForApproval', { title: nextVersion(a.title), replaces: a.id }) }, 'Send revised version') : null,
      )) : h('p', { class: 'pt-empty' }, 'No approvals yet.'),
      !isTeam && revising ? h('div', { class: 'pt-form' }, field('changes', { type: 'text', placeholder: 'What should change?', maxlength: 200, 'aria-label': 'What should change?' }),
        h('button', { type: 'button', class: 'pt-btn', onclick: () => submit('changes', 'requestChanges', (v) => ({ id: revising, note: v }), () => { revising = null; }) }, 'Send')) : null,
      isTeam ? h('div', { class: 'pt-form' }, field('newApproval', { type: 'text', placeholder: 'Item to send for approval, e.g. Contact page copy', maxlength: 60, 'aria-label': 'Item to send for approval' }),
        h('button', { type: 'button', class: 'pt-btn', onclick: () => submit('newApproval', 'sendForApproval', (v) => ({ title: v })) }, 'Send for approval')) : null,
    ];
  }
  if (tab === 'documents') return [
    c.docs.length ? c.docs.map((d) => h('div', { class: 'pt-row' }, h('div', { class: 'grow' }, h('strong', null, d.name), h('small', null, `${d.by === 'team' ? AGENCY : c.contact} · ${d.when}`)), h('span', { class: 'pt-chip team' }, d.by === 'team' ? 'From the team' : 'From the client'))) : h('p', { class: 'pt-empty' }, 'No documents yet.'),
    h('div', { class: 'pt-form' }, field('doc', { type: 'text', placeholder: 'File name, e.g. Product-photos.pdf', maxlength: 70, 'aria-label': 'File name' }),
      h('button', { type: 'button', class: 'pt-btn', onclick: () => submit('doc', 'upload', (v) => ({ name: v })) }, isTeam ? 'Share file (sample)' : 'Upload (sample)')),
    h('p', { class: 'pt-hint' }, `Sample upload: type a file name. Every file is checked first. Allowed types: ${ALLOWED_EXT.join(', ')}. Try “setup.exe” to see the check.`),
  ];
  if (tab === 'messages') return [
    h('div', { class: 'pt-thread', 'aria-live': 'polite' }, c.messages.map((m) => { const mine = (m.from === 'team') === isTeam; return h('div', { class: 'pt-msg ' + (mine ? 'mine' : 'theirs') }, h('small', null, `${m.from === 'team' ? AGENCY : c.contact} · ${m.when}`), m.text); })),
    h('div', { class: 'pt-form' }, field('msg', { placeholder: 'Write a message…', maxlength: 500, rows: 1, 'aria-label': 'Message' }, 'textarea'), h('button', { type: 'button', class: 'pt-btn', onclick: () => submit('msg', 'message', (v) => ({ text: v })) }, 'Send')),
    isTeam && AI.live ? h('button', { type: 'button', class: 'pt-btn ghost', disabled: drafting, onclick: draftReply }, drafting ? 'Drafting…' : 'Draft a reply with AI') : null,
  ];
  if (tab === 'invoices') return [
    c.invoices.map((i) => h('div', { class: 'pt-row' }, h('div', { class: 'grow' }, h('strong', null, `${i.id} · ${i.title}`), h('small', null, i.status === 'paid' ? `Receipt ${i.receipt}` : `Due ${i.due}`)), h('span', { class: 'pt-money' }, money(i.amount)), chip(i.status),
      !isTeam && i.status !== 'paid' ? h('button', { type: 'button', class: 'pt-btn', onclick: () => doAct('pay', { id: i.id }) }, 'Pay (sample)') : null)),
    h('p', { class: 'pt-hint' }, isTeam ? 'Only the client can pay an invoice.' : 'Sample payment: nothing is charged and no card details are collected.'),
  ];
  if (tab === 'activity') return [h('div', { class: 'pt-card' }, logList(c.activity, isTeam)), isTeam ? null : h('p', { class: 'pt-hint' }, 'Every action in this workspace is recorded here.')];
  if (tab === 'notes') return [
    c.notes.map((n) => h('div', { class: 'pt-row' }, h('div', { class: 'grow' }, h('strong', null, n.text), h('small', null, n.when)), h('span', { class: 'pt-chip team' }, 'Team only'))),
    h('div', { class: 'pt-form' }, field('note', { type: 'text', placeholder: 'Add an internal note', maxlength: 300, 'aria-label': 'Internal note' }), h('button', { type: 'button', class: 'pt-btn', onclick: () => submit('note', 'note', (v) => ({ text: v })) }, 'Save note')),
    h('div', { class: 'pt-lock' }, 'Clients never see this tab or these notes.'),
  ];
  return null;
}
function logList(events, isTeam) {
  if (!events.length) return h('p', { class: 'pt-empty' }, 'Nothing yet.');
  return h('ul', { class: 'pt-log' }, events.map((e) => h('li', null, h('time', null, e.t), h('span', { class: e.kind === 'alert' ? 'alert' : '' }, e.text, isTeam && e.internal ? h('span', { class: 'tag' }, 'Team only') : null))));
}
function nextVersion(title) { const m = title.match(/^(.*) v(\d+)$/); return m ? `${m[1]} v${Number(m[2]) + 1}` : `${title} v2`; }

// ---- guided walk-throughs: each step runs through the same rules as a click
function stopWalk() { token++; $('caption').hidden = true; }
async function walk(sc) {
  S = newPortal(); asked = {}; drafts = {}; revising = null; toast = null; popOpen = false; token++; const my = token;
  for (let i = 0; i < sc.steps.length; i++) {
    const st = sc.steps[i];
    viewer = st.as; if (st.as === 'team') teamWs = st.client || 'northwind'; tab = st.tab || 'overview'; toast = null;
    const cap = $('caption'); cap.hidden = false; cap.replaceChildren(h('small', null, `${sc.title} · step ${i + 1} of ${sc.steps.length}`), st.caption);
    render(); await PXT.lead(st); if (my !== token) return;
    const r = runStep(S, st); if (st.action || st.open) toast = { ok: r.ok, text: r.ok ? r.message : r.reason };
    if (st.action === 'advance' || st.action === 'approve') { /* stay on the same tab so the result is visible */ }
    render(); await PXT.hold(); if (my !== token) return;
  }
  const cap = $('caption'); cap.replaceChildren(h('small', null, 'Walk-through finished'), 'Now try it yourself: switch who you are and click around.');
}

$('ws-select').addEventListener('change', (e) => { teamWs = e.target.value; tab = 'overview'; toast = null; render(); });
$('reset').addEventListener('click', () => { stopWalk(); S = newPortal(); viewer = 'northwind'; teamWs = 'northwind'; tab = 'overview'; toast = null; popOpen = false; drafts = {}; revising = null; asked = {}; render(); });
render();
aiStatus().then((s) => { AI = s; render(); });
addEventListener('pxt:stop', stopWalk);
