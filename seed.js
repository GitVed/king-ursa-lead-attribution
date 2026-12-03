// seed.js
// Fills the database with ~60 fake leads so the dashboard has something to show.
// Usage: npm run seed            (adds fake data)
//        npm run seed -- --reset (wipes the tables first)
// All names and companies are made up.

const { openDb } = require('./db');
const { classify } = require('./classify');

// Fake "arrivals": the raw data a visitor might bring, plus how common it is
// and how likely that kind of lead is to book a meeting (made-up numbers).
const ARRIVALS = [
  { weight: 8, meetRate: 0.45, t: { referrer: 'https://www.perplexity.ai/' } },
  { weight: 5, meetRate: 0.40, t: { utm_source: 'chatgpt.com' } },
  { weight: 2, meetRate: 0.35, t: { referrer: 'https://gemini.google.com/' } },
  { weight: 10, meetRate: 0.20, t: { referrer: 'https://www.google.com/' } },
  { weight: 4, meetRate: 0.15, t: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'brand' } },
  { weight: 9, meetRate: 0.15, t: { utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'ursa_index_q4' } },
  { weight: 4, meetRate: 0.05, t: { referrer: 'https://l.instagram.com/' } },
  { weight: 5, meetRate: 0.30, t: { utm_source: 'campaign_ai_power_10', utm_medium: 'pr' } },
  { weight: 3, meetRate: 0.10, t: { referrer: 'https://www.marketingmag.ca/' } },
  { weight: 10, meetRate: 0.20, t: {} }, // typed the URL / unknown
];

const FIRST = ['Maya', 'Jordan', 'Priya', 'Liam', 'Aisha', 'Noah', 'Chloe', 'Ethan', 'Sofia', 'Marcus', 'Hana', 'Owen'];
const LAST = ['Chen', 'Taylor', 'Singh', 'Martin', 'Okafor', 'Roy', 'Tremblay', 'Kim', 'Rossi', 'Brown'];
const COMPANIES = ['Northstar Retail', 'Maple Fintech', 'Lakeshore Foods', 'Brightline Health', 'Polar Outfitters', 'Harbour Media', 'Juniper Telecom'];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function pickWeighted(items) {
  let r = Math.random() * items.reduce((s, i) => s + i.weight, 0);
  for (const i of items) if ((r -= i.weight) < 0) return i;
  return items[items.length - 1];
}

const db = openDb();
if (process.argv.includes('--reset')) {
  db.exec('DELETE FROM meetings; DELETE FROM leads;');
}

const insertLead = db.prepare(`
  INSERT INTO leads (created_at, name, email, company, message, channel, source,
                     referrer, utm_source, utm_medium, utm_campaign, landing_page, first_seen_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
const insertMeeting = db.prepare(`
  INSERT INTO meetings (event_id, lead_id, email, scheduled_for, booked_at) VALUES (?, ?, ?, ?, ?)
`);

const N = 60;
let meetings = 0;
for (let i = 0; i < N; i++) {
  const a = pickWeighted(ARRIVALS);
  const { channel, source } = classify(a.t);
  const created = new Date(Date.now() - Math.random() * 42 * 864e5); // last 6 weeks
  const name = `${pick(FIRST)} ${pick(LAST)}`;
  const email = `${name.toLowerCase().replace(' ', '.')}.${i}@example.com`;

  const info = insertLead.run(
    created.toISOString(), name, email, pick(COMPANIES), 'Interested in a brand campaign.',
    channel, source,
    a.t.referrer || null, a.t.utm_source || null, a.t.utm_medium || null, a.t.utm_campaign || null,
    '/', created.toISOString()
  );

  if (Math.random() < a.meetRate) {
    const booked = new Date(created.getTime() + Math.random() * 3 * 864e5);
    insertMeeting.run(`seed_${i}`, Number(info.lastInsertRowid), email,
      new Date(booked.getTime() + 5 * 864e5).toISOString(), booked.toISOString());
    meetings++;
  }
}

console.log(`Seeded ${N} leads and ${meetings} meetings.`);
