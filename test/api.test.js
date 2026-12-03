// End-to-end test: form -> lead -> meeting webhook -> stats, using an in-memory database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../server');
const { openDb } = require('../db');

async function withServer(fn) {
  const server = createApp(openDb(':memory:')).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  try { await fn({ base, post }); } finally { server.close(); }
}

test('a lead keeps its source all the way to a booked meeting', async () => {
  await withServer(async ({ base, post }) => {
    const lead = await post('/api/leads', {
      name: 'Test Person', email: 'Test@Example.com',
      attribution: { referrer: 'https://www.perplexity.ai/' },
    });
    assert.equal(lead.status, 201);
    const leadBody = await lead.json();
    assert.equal(leadBody.channel, 'AI Search');

    const meeting = await post('/api/webhooks/meeting-booked', { event_id: 'evt_1', email: 'test@example.com' });
    assert.equal(meeting.status, 201);
    const meetingBody = await meeting.json();
    assert.equal(meetingBody.matched_lead, leadBody.id);
    assert.equal(meetingBody.channel, 'AI Search');

    // Same webhook sent again (a retry) must not count twice.
    const retry = await post('/api/webhooks/meeting-booked', { event_id: 'evt_1', email: 'test@example.com' });
    assert.equal((await retry.json()).duplicate, true);

    const stats = await (await fetch(base + '/api/stats')).json();
    assert.equal(stats.totals.leads, 1);
    assert.equal(stats.totals.meetings, 1);
    assert.equal(stats.totals.lead_to_meeting_rate, 100);
  });
});

test('bad form data is rejected, not saved', async () => {
  await withServer(async ({ base, post }) => {
    const res = await post('/api/leads', { name: '', email: 'not-an-email' });
    assert.equal(res.status, 400);
    const stats = await (await fetch(base + '/api/stats')).json();
    assert.equal(stats.totals.leads, 0);
  });
});
