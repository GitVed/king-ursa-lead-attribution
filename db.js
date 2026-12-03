// db.js
// Opens the SQLite database and creates the two tables if they don't exist.
// Uses Node's built-in SQLite (node:sqlite), so there is nothing to install.

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_FILE = path.join(__dirname, 'data', 'leads.db');

function openDb(file = process.env.DB_FILE || DEFAULT_FILE) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);

  db.exec(`
    PRAGMA foreign_keys = ON;

    -- One row per contact-form submission.
    CREATE TABLE IF NOT EXISTS leads (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at    TEXT NOT NULL,
      name          TEXT NOT NULL,
      email         TEXT NOT NULL,
      company       TEXT,
      message       TEXT,
      -- cleaned-up result from classify.js
      channel       TEXT NOT NULL,
      source        TEXT NOT NULL,
      -- raw data kept as-is, so we can re-classify later if rules change
      referrer      TEXT,
      utm_source    TEXT,
      utm_medium    TEXT,
      utm_campaign  TEXT,
      landing_page  TEXT,
      first_seen_at TEXT
    );

    -- One row per booked meeting. lead_id links it back to the lead
    -- (and so to the channel). It stays NULL if no lead matches.
    CREATE TABLE IF NOT EXISTS meetings (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id      TEXT NOT NULL UNIQUE,  -- stops duplicates when a webhook is retried
      lead_id       INTEGER REFERENCES leads(id),
      email         TEXT NOT NULL,
      scheduled_for TEXT,
      booked_at     TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_leads_email ON leads(email);
  `);

  return db;
}

module.exports = { openDb };
