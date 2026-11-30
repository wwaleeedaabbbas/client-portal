// Pixel AI Solutions: client portal demo engine.
// Fixed rules on invented data (Brightside Studio and two fictional clients). No server, accounts, payments or network.

export const AGENCY = 'Brightside Studio';
export const ALLOWED_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'docx', 'xlsx', 'pptx', 'txt'];
export const TEAM = { type: 'team' };
export const asClient = (clientId) => ({ type: 'client', clientId });

const SEED = {
  clients: {
    northwind: {
      id: 'northwind', name: 'Northwind Studio', project: 'Website redesign', contact: 'Maya Chen',
      stages: ['Kickoff', 'Design', 'Review', 'Launch'], current: 2,
      approvals: [
        { id: 'ap1', title: 'Brand colour palette', stage: 1, status: 'approved' },
        { id: 'ap2', title: 'Homepage design v2', stage: 2, status: 'pending' },
        { id: 'ap3', title: 'Mobile layout', stage: 2, status: 'pending' },
      ],
      docs: [
        { id: 'd1', name: 'Project-brief.pdf', by: 'team', when: 'Mon 10:05' },
        { id: 'd2', name: 'Brand-guidelines.pdf', by: 'client', when: 'Tue 14:20' },
        { id: 'd3', name: 'Homepage-design-v2.pdf', by: 'team', when: 'Today 09:12' },
      ],
      messages: [
        { from: 'team', text: 'Homepage v2 and the mobile layout are ready for your review.', when: 'Today 09:15' },
        { from: 'client', text: 'Thanks, we will go through them today.', when: 'Today 09:40' },
      ],
      invoices: [
        { id: 'INV-1042', title: 'Deposit', amount: 2400, status: 'paid', receipt: 'RCT-1042' },
        { id: 'INV-1043', title: 'Design milestone', amount: 3600, status: 'due', due: 'Fri 5 Dec' },
      ],
      notes: [{ text: 'Maya prefers short emails. Budget is flexible if launch is before 15 Jan.', when: 'Mon 11:00' }],
    },
    harbor: {
      id: 'harbor', name: 'Harbor & Co', project: 'Brand refresh', contact: 'Amira Saleh',
      stages: ['Discovery', 'Concepts', 'Feedback', 'Delivery'], current: 1,
      approvals: [{ id: 'ap4', title: 'Logo concept B', stage: 1, status: 'pending' }],
      docs: [
        { id: 'd4', name: 'Discovery-notes.pdf', by: 'team', when: 'Last week' },
        { id: 'd5', name: 'Logo-concepts.pdf', by: 'team', when: 'Today 08:30' },
      ],
      messages: [{ from: 'team', text: 'Three logo concepts are in the documents. Concept B is our recommendation.', when: 'Today 08:35' }],
      invoices: [{ id: 'INV-2007', title: 'Kickoff payment', amount: 1800, status: 'due', due: 'Wed 3 Dec' }],
      notes: [{ text: 'Amira makes the final call. Copy her on every approval request.', when: 'Last week' }],
    },
  },
  activity: [
    { clientId: 'northwind', who: 'team', text: 'Shared Homepage-design-v2.pdf', kind: 'info', internal: false, t: 'Today 09:12' },
    { clientId: 'northwind', who: 'team', text: 'Sent "Homepage design v2" for approval', kind: 'info', internal: false, t: 'Today 09:14' },
    { clientId: 'harbor', who: 'team', text: 'Sent "Logo concept B" for approval', kind: 'info', internal: false, t: 'Today 08:36' },
  ],
  notifs: {
    team: [],
    northwind: [{ text: 'Approval needed: Homepage design v2', unread: true }, { text: 'Approval needed: Mobile layout', unread: true }],
    harbor: [{ text: 'Approval needed: Logo concept B', unread: true }],
  },
};

const clone = (x) => JSON.parse(JSON.stringify(x));
export function newPortal() { const s = clone(SEED); s.clock = 40; s.seq = 100; return s; }
const stamp = (s) => { s.clock += 1 + (s.seq % 2); const h = 10 + Math.floor(s.clock / 60), m = s.clock % 60; return `Today ${h}:${String(m).padStart(2, '0')}`; };
export const money = (n) => '$' + n.toLocaleString('en-US');

function log(s, clientId, who, text, kind = 'info', internal = false) {
  s.seq++; s.activity.unshift({ clientId, who, text, kind, internal, t: stamp(s) });
}
function notify(s, to, text) { s.notifs[to].unshift({ text, unread: true }); }
const nm = (s, id) => s.clients[id].name;
const who = (role) => (role.type === 'team' ? 'team' : 'client');
const ok = (message) => ({ ok: true, message });
const no = (reason) => ({ ok: false, reason });

// ---- access: a client can only ever reach their own workspace
export function canOpen(role, clientId) { return role.type === 'team' || role.clientId === clientId; }

export function open(s, role, clientId) {
  if (!s.clients[clientId]) return no('That workspace does not exist.');
  if (!canOpen(role, clientId)) {
    log(s, role.clientId, 'system', `Blocked: ${nm(s, role.clientId)} tried to open the ${nm(s, clientId)} workspace`, 'alert', true);
    return no('Access denied. You can only see your own workspace. The attempt was recorded.');
  }
  return { ok: true, data: view(s, role, clientId) };
}

// what this role is allowed to see for a workspace (internal notes and internal log lines never reach a client)
export function view(s, role, clientId) {
  const c = clone(s.clients[clientId]);
  const isTeam = role.type === 'team';
  if (!isTeam) delete c.notes;
  c.activity = s.activity.filter((e) => e.clientId === clientId && (isTeam || !e.internal));
  c.notifications = s.notifs[isTeam ? 'team' : clientId];
  c.stageClear = stageClear(s.clients[clientId]);
  c.attention = attention(s, role, clientId);
  return c;
}

const live = (c) => c.approvals.filter((a) => !a.superseded);
export function stageClear(c) { return live(c).filter((a) => a.stage === c.current).every((a) => a.status === 'approved'); }

export function attention(s, role, clientId) {
  const c = s.clients[clientId]; const items = [];
  if (role.type === 'client') {
    for (const a of live(c)) if (a.status === 'pending') items.push({ kind: 'approval', text: `Approve: ${a.title}`, tab: 'approvals' });
    for (const i of c.invoices) if (i.status !== 'paid') items.push({ kind: 'invoice', text: `Pay ${i.id} (${money(i.amount)}), due ${i.due}`, tab: 'invoices' });
  } else {
    for (const a of live(c)) {
      if (a.status === 'pending') items.push({ kind: 'approval', text: `Waiting on ${c.name}: ${a.title}`, tab: 'approvals' });
      if (a.status === 'changes') items.push({ kind: 'changes', text: `Changes requested: ${a.title}`, tab: 'approvals' });
    }
    if (stageClear(c) && c.current < c.stages.length - 1) items.push({ kind: 'advance', text: `All approvals done: ready to move ${c.name} to ${c.stages[c.current + 1]}`, tab: 'overview' });
    for (const i of c.invoices) if (i.status !== 'paid') items.push({ kind: 'invoice', text: `${i.id} unpaid (${money(i.amount)})`, tab: 'invoices' });
  }
  return items;
}

// ---- actions
export function act(s, role, clientId, action, p = {}) {
  const c = s.clients[clientId];
  if (!c) return no('That workspace does not exist.');
  if (!canOpen(role, clientId)) { open(s, role, clientId); return no('Access denied. You can only act in your own workspace.'); }
  const isTeam = role.type === 'team';
  const denyRole = (what) => { log(s, clientId, 'system', `Blocked: ${isTeam ? 'team member' : nm(s, clientId) + ' user'} tried to ${what}`, 'alert', true); };

  switch (action) {
    case 'upload': {
      const name = String(p.name || '').trim();
      if (!name || name.length > 60 || /[\\/:*?"<>|]/.test(name)) return no('Please give a file name of up to 60 characters, without slashes or special characters.');
      const ext = (name.split('.').pop() || '').toLowerCase();
      if (!name.includes('.') || !ALLOWED_EXT.includes(ext)) { log(s, clientId, 'system', `File check failed: ${name} (type not allowed)`, 'alert', isTeam ? false : false); return no(`File check failed: .${ext} is not an allowed type. Allowed: ${ALLOWED_EXT.join(', ')}.`); }
      s.seq++; c.docs.unshift({ id: 'd' + s.seq, name, by: who(role), when: stamp(s) });
      log(s, clientId, who(role), `${isTeam ? 'Shared' : 'Uploaded'} ${name}`, 'success');
      notify(s, isTeam ? clientId : 'team', isTeam ? `New document: ${name}` : `${c.name} uploaded ${name}`);
      return ok(`${name} added. File type checked.`);
    }
    case 'message': {
      const text = String(p.text || '').trim();
      if (!text) return no('Write a message first.');
      if (text.length > 500) return no('Messages can be up to 500 characters.');
      c.messages.push({ from: who(role), text, when: stamp(s) });
      log(s, clientId, who(role), isTeam ? 'Sent a message' : `${c.contact} sent a message`, 'info');
      notify(s, isTeam ? clientId : 'team', isTeam ? 'New message from Brightside Studio' : `New message from ${c.name}`);
      return ok('Message sent.');
    }
    case 'approve':
    case 'requestChanges': {
      if (isTeam) { denyRole('approve on the client\'s behalf'); return no('Only the client can approve or request changes.'); }
      const a = c.approvals.find((x) => x.id === p.id && !x.superseded);
      if (!a) return no('That approval no longer exists.');
      if (a.status !== 'pending') return no('That item has already been answered.');
      if (action === 'approve') {
        a.status = 'approved'; log(s, clientId, 'client', `${c.contact} approved "${a.title}"`, 'success');
        notify(s, 'team', `${c.name} approved: ${a.title}`);
        if (stageClear(c) && c.current < c.stages.length - 1) notify(s, 'team', `${c.name}: all ${c.stages[c.current]} approvals are done. Ready for ${c.stages[c.current + 1]}.`);
        return ok(`Approved: ${a.title}.`);
      }
      const note = String(p.note || '').trim();
      if (note.length < 3) return no('Tell the team what to change (a few words is enough).');
      a.status = 'changes'; a.note = note.slice(0, 300);
      log(s, clientId, 'client', `${c.contact} requested changes to "${a.title}"`, 'alert');
      notify(s, 'team', `${c.name} requested changes: ${a.title}`);
      return ok('Changes requested. The team has been told.');
    }
    case 'pay': {
      if (isTeam) { denyRole('pay an invoice for the client'); return no('Only the client can pay an invoice.'); }
      const inv = c.invoices.find((x) => x.id === p.id);
      if (!inv) return no('That invoice does not exist.');
      if (inv.status === 'paid') return no('That invoice is already paid.');
      inv.status = 'paid'; inv.receipt = 'RCT-' + inv.id.split('-')[1];
      log(s, clientId, 'client', `${c.contact} paid ${inv.id} (${money(inv.amount)}), receipt ${inv.receipt}`, 'success');
      notify(s, 'team', `${c.name} paid ${inv.id} (${money(inv.amount)})`);
      return ok(`Paid ${money(inv.amount)}. Sample payment: nothing was charged.`);
    }
    case 'sendForApproval': {
      if (!isTeam) { denyRole('request an approval'); return no('Only the team can send items for approval.'); }
      let title = String(p.title || '').trim(); if (title.length < 3 || title.length > 60) return no('Give the item a title of 3 to 60 characters.');
      if (p.replaces) { const old = c.approvals.find((x) => x.id === p.replaces); if (!old || old.status !== 'changes') return no('Only an item with requested changes can be replaced.'); old.superseded = true; }
      s.seq++; c.approvals.push({ id: 'ap' + s.seq, title, stage: c.current, status: 'pending' });
      log(s, clientId, 'team', `Sent "${title}" for approval`, 'info'); notify(s, clientId, `Approval needed: ${title}`);
      return ok(`Sent "${title}" to ${c.name}.`);
    }
    case 'advance': {
      if (!isTeam) { denyRole('move the project to the next stage'); return no('Only the team can move the project forward.'); }
      if (c.current >= c.stages.length - 1) return no('The project is already at its final stage.');
      const waiting = live(c).filter((a) => a.stage === c.current && a.status !== 'approved').length;
      if (waiting) return no(`${waiting} approval${waiting > 1 ? 's are' : ' is'} still open in ${c.stages[c.current]}. The stage can move once the client has approved.`);
      c.current++; log(s, clientId, 'team', `Moved the project to ${c.stages[c.current]}`, 'success'); notify(s, clientId, `Your project is now in ${c.stages[c.current]}`);
      return ok(`Moved to ${c.stages[c.current]}.`);
    }
    case 'note': {
      if (!isTeam) { denyRole('add an internal note'); return no('Internal notes are for the team only.'); }
      const text = String(p.text || '').trim(); if (!text) return no('Write a note first.'); if (text.length > 300) return no('Notes can be up to 300 characters.');
      c.notes.unshift({ text, when: stamp(s) }); log(s, clientId, 'team', 'Added an internal note (not visible to the client)', 'info', true);
      return ok('Internal note saved. The client cannot see it.');
    }
    case 'markRead': { s.notifs[isTeam ? 'team' : clientId].forEach((n) => { n.unread = false; }); return ok(''); }
    default: return no('Unknown action.');
  }
}

export const unread = (s, role, clientId) => s.notifs[role.type === 'team' ? 'team' : clientId].filter((n) => n.unread).length;

// ---- guided walk-throughs: each step is a real action run through the same rules
export const SCENARIOS = [
  { id: 'approve', title: 'A client approves the design', blurb: 'Approvals, then the stage moves forward.', steps: [
    { as: 'northwind', tab: 'overview', caption: 'Maya opens her portal. One screen shows the stage and what needs her.' },
    { as: 'northwind', tab: 'approvals', action: 'approve', payload: { id: 'ap2' }, caption: 'She approves the homepage design.' },
    { as: 'northwind', tab: 'approvals', action: 'approve', payload: { id: 'ap3' }, caption: 'And the mobile layout. Both approvals are done.' },
    { as: 'team', client: 'northwind', tab: 'overview', action: 'advance', caption: 'The team sees "ready to advance" and moves the project to Launch. Maya is notified.' },
  ] },
  { id: 'changes', title: 'A client asks for changes', blurb: 'Feedback in the portal, not in a long email.', steps: [
    { as: 'harbor', tab: 'approvals', action: 'requestChanges', payload: { id: 'ap4', note: 'Love the mark. Can the blue be darker?' }, caption: 'Amira asks for a darker blue on Logo concept B.' },
    { as: 'team', client: 'harbor', tab: 'approvals', action: 'sendForApproval', payload: { title: 'Logo concept B v2', replaces: 'ap4' }, caption: 'The team sends a revised version. The old one is replaced, not left open.' },
    { as: 'harbor', tab: 'approvals', action: 'approve', payload: { id: 'newest-open' }, caption: 'Amira approves version 2.' },
  ] },
  { id: 'pay', title: 'A client pays an invoice', blurb: 'Sample payment with a receipt.', steps: [
    { as: 'northwind', tab: 'invoices', caption: 'Invoices sit next to the work they belong to.' },
    { as: 'northwind', tab: 'invoices', action: 'pay', payload: { id: 'INV-1043' }, caption: 'Maya pays the design milestone. Nothing is charged in this demo.' },
  ] },
  { id: 'files', title: 'Documents and messages', blurb: 'Files are checked, and the thread stays with the project.', steps: [
    { as: 'northwind', tab: 'documents', action: 'upload', payload: { name: 'Product-photos.zip' }, expectFail: true, caption: 'Maya tries a file type the portal does not accept. The file check stops it.' },
    { as: 'northwind', tab: 'documents', action: 'upload', payload: { name: 'Product-photos.pdf' }, caption: 'A PDF passes the check and is shared with the team.' },
    { as: 'northwind', tab: 'messages', action: 'message', payload: { text: 'Uploaded the product photos. Can we add them to the homepage?' }, caption: 'She asks a question in the project thread.' },
    { as: 'team', client: 'northwind', tab: 'messages', action: 'message', payload: { text: 'Yes. We will add them in the next version.' }, caption: 'The team replies in the same place.' },
  ] },
  { id: 'access', title: 'Permissions in action', blurb: 'Clients only see their own workspace.', steps: [
    { as: 'northwind', tab: 'overview', open: 'harbor', expectFail: true, caption: 'A Northwind user tries to open the Harbor & Co workspace. Access is denied.' },
    { as: 'northwind', tab: 'approvals', action: 'note', payload: { text: 'x' }, client: 'northwind', expectFail: true, caption: 'Internal notes are for the team only. The attempt is blocked.' },
    { as: 'team', client: 'northwind', tab: 'activity', caption: 'The team sees the blocked attempts in the audit trail. The client never does.' },
  ] },
];

export function runStep(s, step) {
  const role = step.as === 'team' ? TEAM : asClient(step.as);
  const clientId = step.client || (step.as === 'team' ? 'northwind' : step.as);
  if (step.open) return open(s, role, step.open);
  if (!step.action) return ok('');
  let payload = step.payload;
  if (payload && payload.id === 'newest-open') {          // ids are made as the demo runs, so a step can ask for "the newest open approval"
    const openItems = live(s.clients[clientId]).filter((a) => a.status === 'pending');
    payload = { ...payload, id: openItems.at(-1)?.id };
  }
  return act(s, role, clientId, step.action, payload);
}
