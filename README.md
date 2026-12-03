# King Ursa: Lead Attribution Prototype

Wires the **Website → Contact form → Meeting booked** connection from the funnel diagram,
so every lead and booked meeting keeps the channel it originally came from.

**The problem it solves:** form submissions and booked meetings don't reach a dashboard, and the
source is lost along the way. So nobody can tell which channel (AI search, Google, LinkedIn,
PR...) actually brings in business.

## Run it

Needs **Node.js 22.13 or newer** (it uses Node's built-in SQLite, so there are no native packages to compile).

```bash
npm install
npm run seed      # optional: adds ~60 fake leads so the dashboard has data
npm start
```

- Demo website: http://127.0.0.1:3000/
- Dashboard: http://127.0.0.1:3000/dashboard.html
- Tests: `npm test`

## Try the demo

1. On the demo site, click a source chip (e.g. **Perplexity**). This acts like a new visitor arriving from there.
2. Fill out the form and click **Send**. The lead is saved with its channel.
3. Click **Simulate: they book a meeting**. A booking-tool webhook fires and links the meeting to that lead.
4. Open the dashboard and watch the numbers update.

## How data moves

```
Visitor lands on the site ──► tracker.js saves first touch (referrer + UTM tags) in a cookie
                                   │
Contact form submit ───────────────┴──► POST /api/leads
                                         validate → classify.js → SQLite (leads)
Booking tool webhook ─────────────────► POST /api/webhooks/meeting-booked
                                         match lead by email → SQLite (meetings)
Dashboard ◄─────────────────────────── GET /api/stats
```

| File | Job |
|---|---|
| `public/tracker.js` | Saves where the visitor came from on their **first** arrival |
| `public/index.html` | Mock King Ursa contact page and demo controls |
| `server.js` | The API: receives leads and webhooks, serves stats |
| `classify.js` | Turns raw referrer and UTM data into one channel (AI Search, Social, Paid Search...) |
| `db.js` | SQLite tables: `leads` and `meetings` |
| `public/dashboard.html` | Leads and meetings by channel, key numbers, latest leads |
| `seed.js` | Fake data |
| `test/` | Unit tests for the classifier, plus an end-to-end API test |

## Design decisions

- **Capture the source on arrival, not at form submit.** By the time someone submits a form they've
  clicked around, and the original referrer is gone.
- **Cookie, not localStorage.** On the real site the cookie is set on `.kingursa.com`, so it's shared
  by `kingursa.com` and `ursaindex.kingursa.com`. Otherwise a visitor moving between the two loses their source.
- **UTM tags beat the referrer.** A tagged link is deliberate. AI tools are checked before search engines
  (so `gemini.google.com` counts as AI, not Google), and ChatGPT adds `utm_source=chatgpt.com` to the links it shows.
- **Raw data is stored next to the channel**, so leads can be re-classified if the rules change.
- **Webhooks are idempotent.** `event_id` is unique, so a retried webhook doesn't double-count a meeting.
- **Validate before saving**, so bad form data never reaches reporting.

## What's real and what's mocked

- **Real:** the API, the database, the classification, the cookie capture and the tests.
- **Mocked:**
  - The website is a demo page.
  - The booking tool is simulated by a button that sends the kind of webhook a tool like Calendly would send.
  - `?demo_referrer=` stands in for a real referrer, which a link can't fake.
  - Seed data is invented.
- **Lead scoring is not included.** There's no AI step yet (see next steps).

## What I'd do next

- Connect a real booking tool (e.g. Calendly webhooks, passing UTM values through the booking link) and verify its signature.
- Send new leads to the CRM or Slack, and include their source so sales has context.
- Add an LLM step that reads the form message and tags intent or budget.
- Track AI-search visibility (a fixed set of prompts run weekly) and show it next to AI-search leads on this dashboard.
- Add a date filter and a trend over time to the dashboard.
