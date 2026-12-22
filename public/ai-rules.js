import { money } from './engine.js';

// What the AI is told: built from the role-filtered view, so it cannot know more than the person asking.
export function factsFor(c, forClient) {
  return {
    client: c.name, contact: c.contact, project: c.project, stage: c.stages[c.current], stages: c.stages,
    approvals: c.approvals.filter((a) => !a.superseded).map((a) => ({ title: a.title, status: a.status, note: a.note })),
    documents: c.docs.map((d) => ({ name: d.name, when: d.when })),
    messages: c.messages.slice(-6).map((m) => ({ from: m.from, text: m.text, when: m.when })),
    invoices: c.invoices.map((i) => ({ id: i.id, title: i.title, amount: money(i.amount), status: i.status, due: i.due })),
    ...(forClient ? {} : { waiting: c.attention.map((a) => a.text) }),
  };
}

export const textOf = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
