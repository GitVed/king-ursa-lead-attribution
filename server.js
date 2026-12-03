// server.js
// The "pipe". Three endpoints:
//   POST /api/leads                    website contact form -> database
//   POST /api/webhooks/meeting-booked  booking tool -> database (linked to the lead)
//   GET  /api/stats                    database -> dashboard

const path = require('node:path');
const express = require('express');
const { openDb } = require('./db');
const { classify, CHANNELS } = require('./classify');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Trim a value to a string of at most `max` characters (or null if empty).
function clean(value, max = 500) {
  if (value === undefined || value === null) return null;
  const s = String(value).trim().slice(0, max);
  return s === '' ? null : s;
}

function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  // ---------- 1. Contact form -> lead ----------
  app.post('/api/leads', (req, res) => {
    const body = req.body || {};
    const name = clean(body.name, 120);
    const email = clean(body.email, 200)?.toLowerCase() ?? null;

    // Validate before saving, so bad data never reaches the dashboard.
    const errors = [];
    if (!name) errors.push('name is required');
    if (!email || !EMAIL_RE.test(email)) errors.push('a valid email is required');
    if (errors.length) return res.status(400).json({ errors });

    const a = body.attribution || {};
    const raw = {
      referrer: clean(a.referrer),
      utm_source: clean(a.utm_source, 100),
      utm_medium: clean(a.utm_medium, 100),
      utm_campaign: clean(a.utm_campaign, 100),
      landing_page: clean(a.landing_page),
      first_seen_at: clean(a.first_seen_at, 40),
    };
    const { channel, source } = classify(raw);

    const info = db.prepare(`
      INSERT INTO leads (created_at, name, email, company, message, channel, source,
                         referrer, utm_source, utm_medium, utm_campaign, landing_page, first_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      new Date().toISOString(), name, email, clean(body.company, 120), clean(body.message, 2000),
      channel, source,
      raw.referrer, raw.utm_source, raw.utm_medium, raw.utm_campaign, raw.landing_page, raw.first_seen_at
    );

    res.status(201).json({ id: Number(info.lastInsertRowid), channel, source });
  });

  // ---------- 2. Booking tool webhook -> meeting ----------
  // Mock of what a tool like Calendly sends when someone books.
  // Shape: { event_id, email, scheduled_for }
  app.post('/api/webhooks/meeting-booked', (req, res) => {
    // Simple shared secret, so random people can't post fake bookings.
    const secret = process.env.WEBHOOK_SECRET;
    if (secret && req.get('x-webhook-secret') !== secret) {
      return res.status(401).json({ error: 'bad webhook secret' });
    }

    const body = req.body || {};
    const eventId = clean(body.event_id, 100);
    const email = clean(body.email, 200)?.toLowerCase() ?? null;
    if (!eventId || !email) return res.status(400).json({ errors: ['event_id and email are required'] });

    // Link to the most recent lead with this email.
    const lead = db.prepare('SELECT id, channel FROM leads WHERE email = ? ORDER BY id DESC LIMIT 1').get(email);

    // INSERT OR IGNORE + UNIQUE(event_id): if the tool sends the same
    // event twice (webhooks get retried), we only count it once.
    const info = db.prepare(`
      INSERT OR IGNORE INTO meetings (event_id, lead_id, email, scheduled_for, booked_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(eventId, lead ? lead.id : null, email, clean(body.scheduled_for, 40), new Date().toISOString());

    res.status(info.changes ? 201 : 200).json({
      duplicate: info.changes === 0,
      matched_lead: lead ? lead.id : null,
      channel: lead ? lead.channel : null,
    });
  });

  // ---------- 3. Numbers for the dashboard ----------
  app.get('/api/stats', (req, res) => {
    const totalLeads = db.prepare('SELECT COUNT(*) AS n FROM leads').get().n;
    const knownSource = db.prepare("SELECT COUNT(*) AS n FROM leads WHERE channel != 'Direct'").get().n;
    const meetings = db.prepare('SELECT COUNT(*) AS n FROM meetings').get().n;
    const unmatched = db.prepare('SELECT COUNT(*) AS n FROM meetings WHERE lead_id IS NULL').get().n;
    const leadsWithMeeting = db.prepare('SELECT COUNT(DISTINCT lead_id) AS n FROM meetings WHERE lead_id IS NOT NULL').get().n;

    const rows = db.prepare(`
      SELECT l.channel,
             COUNT(*) AS leads,
             SUM(CASE WHEN EXISTS (SELECT 1 FROM meetings m WHERE m.lead_id = l.id) THEN 1 ELSE 0 END) AS meetings
      FROM leads l
      GROUP BY l.channel
    `).all();
    const byChannel = CHANNELS.map((c) => {
      const r = rows.find((x) => x.channel === c) || { leads: 0, meetings: 0 };
      return { channel: c, leads: r.leads, meetings: r.meetings };
    });

    const recent = db.prepare(`
      SELECT l.id, l.created_at, l.name, l.company, l.channel, l.source,
             EXISTS (SELECT 1 FROM meetings m WHERE m.lead_id = l.id) AS has_meeting
      FROM leads l ORDER BY l.created_at DESC LIMIT 10
    `).all();

    const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    res.json({
      totals: {
        leads: totalLeads,
        meetings,
        lead_to_meeting_rate: pct(leadsWithMeeting, totalLeads),
        known_source_rate: pct(knownSource, totalLeads),
        ai_search_leads: byChannel.find((c) => c.channel === 'AI Search').leads,
        unmatched_meetings: unmatched,
      },
      by_channel: byChannel,
      recent: recent.map((r) => ({ ...r, has_meeting: Boolean(r.has_meeting) })),
    });
  });

  return app;
}

// Only start listening when run directly (`npm start`), not in tests.
if (require.main === module) {
  const http = require('node:http');
  const port = Number(process.env.PORT) || 3000;
  const server = http.createServer(createApp(openDb()));

  // If the port can't be used, say so clearly instead of failing silently.
  server.on('error', (err) => {
    console.error(`\nCould not start the server on port ${port} (${err.code}).`);
    if (err.code === 'EADDRINUSE') console.error('Another program is using this port.');
    if (err.code === 'EACCES') console.error('Windows has reserved this port.');
    console.error('Try another port, e.g. in PowerShell:  $env:PORT=8080; npm start\n');
    process.exit(1);
  });

  // 127.0.0.1 (IPv4) only: on Windows, IPv6 ports are sometimes reserved.
  server.listen(port, '127.0.0.1', () => {
    console.log(`Website:   http://127.0.0.1:${port}/`);
    console.log(`Dashboard: http://127.0.0.1:${port}/dashboard.html`);
    console.log('Leave this window open. Press Ctrl+C to stop.');
  });
}

module.exports = { createApp };
