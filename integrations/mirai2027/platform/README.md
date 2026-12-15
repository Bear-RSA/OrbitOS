# MiraiStack CRM

The MiraiStack team's sales desk: one shared place for leads, tenders, proposals, money and content. It runs at [miraistack-desk.vercel.app](https://miraistack-desk.vercel.app). Each team member signs in with their own password.

MiraiStack is a Durban studio with two service lines: **Web and digital**, and **Automations** (the services that were offered as Kengan Automations).

## What it does

| Area | Tabs |
|---|---|
| Sales | Pipeline (stages, follow-ups, proposals sent, tenders applied for), All leads, Concept websites, Tenders, Proposals, Services |
| Money | Money calendar, Debit orders, Accounts (bank statement import), Money goals |
| Events and content | Events (MiraiStack networking and FitSocial community), Content calendar with ideas bank |
| Team | History: who changed what, and when |

## Services

The **Services** tab is the catalogue. Prices for the Automations services are set there by the team. Once an Automations service has a price, it shows up as an add-on when you build a proposal. On any lead you can also tick the services that client needs.

### Web and digital

| Service | Price |
|---|---|
| Starter website: up to 3 pages, live in 5 to 7 business days | R1 499 once-off |
| Business website: up to 5 pages, blog, gallery, SEO, Google Business Profile | R1 999 once-off |
| Professional website: custom design, AI chatbot, online booking, up to 10 pages | R2 499 once-off |
| Hosting, email and maintenance | from R199 a month |
| SEO plans | from R499 a month |
| Add-ons: e-commerce, PayGate, logo, content writing, extra pages, Google Ads, email marketing | priced per item |

### Automations

| Service | What it does |
|---|---|
| AI agents for chat, WhatsApp and voice | Answers your customers on your website, WhatsApp or phone line, takes enquiries and bookings, and hands over to a person when it should |
| AI customer service desk | Chatbots, voicebots and virtual assistants for contact centres and public services |
| Workflow automation and RPA | Approvals, reminders, reports and copying data between systems, done automatically and logged |
| CRM, API and Microsoft 365 integrations | Connects CRM, accounting, email, Microsoft 365 and the Power Platform so nobody retypes information |
| Document processing and e-signature | Reads invoices, forms and IDs, files them and gets documents signed online |
| Data dashboards and AI analytics | Live dashboards, forecasts and alerts built from your own data |
| Private AI for your business | An AI assistant over your own documents that stays under your control |
| Software maintenance and support | Monitoring, fixes, updates and small changes after go-live |

Automations services are priced on quote.

## How it is built

- `public/index.html` is the whole app: one file of HTML, CSS and plain JavaScript, with no build step. PDF reading uses pdf.js, which lives in `public/vendor/pdfjs`.
- `api/` contains the Vercel serverless functions:
  - `state.js` loads the shared data.
  - `patch.js` saves changes and writes the history log.
  - `bank.js` handles imported bank transactions.
  - `site.js` and `media.js` generate the concept websites.
- Data lives in Vercel Blob as `desk/state.json` and `desk/bank.json`, which are private. Saves use ETags, so two people editing at once can't overwrite each other.

## Running it locally

```bash
npm install
# .env.local needs BLOB_READ_WRITE_TOKEN, TEAM_PASSWORD and TEAM_USERS
node --env-file=.env.local scripts/dev-server.js   # http://localhost:5178
```

The local server reads and writes the **live** data, so delete any test records when you are done.

Environment variables (set in Vercel, never committed):

| Name | Purpose |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Access to the Blob store |
| `TEAM_PASSWORD` | Shared fallback password |
| `TEAM_USERS` | JSON map of each person's name to the SHA-256 hash of their password |

## Deploying

```bash
npx vercel@latest deploy --prod
```
