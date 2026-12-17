# Ameen · أمين

Facility management for residential compounds in Saudi Arabia: daily cleaning,
periodic inspection, regular maintenance, repairs on request, and monthly
payment collection with WhatsApp reminders.

One web app, four portals, one database:

| Portal | Path | Who |
| --- | --- | --- |
| Tenant | `/tenant` | Report an issue with photos, follow it, rate it, see and pay monthly bills |
| Field worker | `/worker` | Today's jobs, start, checklist, before and after photos, finish, flag a problem |
| Owner (client) | `/client` | Approve or send back finished work, open and overdue jobs, monthly report, collections |
| Ameen team | `/admin` | Assign jobs, recurring schedules, bills and reminders, setup, website leads |

Also: the public landing page with free-inspection booking (`/`, built to `docs/landing-page/`), privacy and terms pages (`/privacy`, `/terms`), phone sign-in
with a one-time code (`/login`), and the tenant payment page (`/pay/<token>`).

## Run it locally

```bash
npm install
cp .env.example .env
npm run db:push     # create the SQLite database
npm run db:seed     # sample data: Yasmin Compound, Rawdah Residence
npm run dev         # http://localhost:3000
```

Sign in with these sample numbers. In test mode the one-time code is shown on screen.

| Number | Role |
| --- | --- |
| 0500000001 | Ameen team (admin) |
| 0500000002 | Owner, Yasmin Real Estate |
| 0500000003 | Tenant, Sara, Apt 12 (Arabic) |
| 0500000005 | Tenant, Mohammed, Apt 7 (English) |
| 0500000004 | Worker, Imran, cleaning (English) |
| 0500000006 | Worker, Ahmed, maintenance |

All money amounts in the sample data are placeholders.

## How the main flows work

**Jobs.** A job comes from a tenant or owner request, an admin, or a recurring
schedule. Every site has a service area (Dammam, Al Khobar, Dhahran, ...) and every
technician covers one or more areas. A new job goes automatically to the technician
who covers the site's area and has the fewest jobs that day; a job is never given to
a technician whose areas are set to somewhere else, automatically or by hand. A
technician whose areas are not set yet (for example one added before areas existed)
gets the jobs nobody in the area can take, so work still reaches them. A site with no area yet can
go to any technician. When a job still can't be placed, the "Waiting to be
assigned" page says why (no technician covers the area, or nobody there has the
skill) and the technicians page shows how many open jobs no technician holds. Jobs
held by a technician who was switched off are handed out again. Jobs nobody
fits stay in "Waiting to be assigned" on the admin home, where admin picks a worker
and a time. Waiting jobs are handed out again by the daily job and whenever a
technician's areas or skills, or a site's area, change.

**Today's work.** `/admin/jobs/today` (first tile on the admin home) is the
supervisor's daily board: every job for the day with counts for done, in progress,
not started, late and waiting for a technician; each technician's jobs; and a log
of everything that happened today (created, assigned automatically or by whom,
started, finished, approved). A job is late when a request has not started within
4 hours or a scheduled job has not started 30 minutes after its time. Opening the
admin home also hands out any job still waiting for a technician. The worker starts, completes the
checklist, adds before and after photos (at least one after photo is required)
and finishes. The owner approves, or sends it back with a reason, which reopens
it. A failed item on an inspection creates a repair job automatically. Requests
not started within 4 hours show as overdue to admin and owner.

**Technicians.** `/admin/workers` lists every technician, with or without jobs, as
cards: employee number, mobile (tap to call), company, areas, skills, language, and
today / open / waiting-for-approval counts, with tabs for active and switched-off.
"Add technician" is always at the top; "Edit details" opens `/admin/workers/<id>` to
change anything, see their open jobs, or switch them off (nothing is deleted: they
can't sign in, jobs they hadn't started go to others, and they can be switched back
on). The add form keeps what was typed and shows any problem at the top; a number
that belongs to a switched-off technician brings them back.

**Specialties.** Every technician has one or more skills (AC, plumbing, electrical,
cleaning, general maintenance), set on the workers page. A request with a category
goes to the least busy technician in the area who has that skill. If nobody in the
area has it, it goes to technicians whose skills are not set yet; a technician whose
skills are set to something else never gets it automatically. If nobody fits, it
waits for admin.

**Report by voice or video.** The tenant home's main action is a big button: record a
voice note (up to 60 seconds) or film a video. The recording is uploaded, turned into
text (ElevenLabs Scribe, which handles Saudi Arabic), and Claude picks the category,
writes a short title and flags danger as urgent (it also looks at one frame of a video).
The tenant sees the result, can change the category, and sends it with one tap; the
request is then assigned like any other. The voice note plays on the job page for admin
and the worker. Code: `src/lib/ai.ts`, `src/components/VoiceReport.tsx`.
Without `ELEVENLABS_API_KEY` there is no transcript and the tenant picks the category;
without `ANTHROPIC_API_KEY` a keyword list (Arabic and English) picks it.

**WhatsApp agent.** A tenant sends a voice note, photo, video or text to Ameen's WhatsApp
number. The agent (`src/lib/agent.ts`, Claude) reads everything in the conversation and
either asks one short question (at most two), or replies with up to three likely causes
(most likely first), how each is fixed and what the tenant can safely do themselves, then an
approximate cost (labor plus materials) with three buttons: send a technician, I'll fix it
myself, talk to someone. Replies follow the language the tenant wrote in. **The job is
created only when the tenant taps "send a technician"** (or types yes); it is then assigned
like any other request and the tenant gets the technician and time. Dangerous situations
(sparks, gas, water through a ceiling) get safety instructions and an urgent job at once.
Prices are never written by the model: it picks labor and material keys from the price list
(`src/lib/pricing.ts`, editable on `/admin/prices`, each row with its source and the date it
was checked) and the code adds them up. Labor ranges come from published prices of Saudi home
service platforms; material prices are placeholders until the store price check is added. The
accepted estimate shows on the job page for admin and the technician. Numbers that are not a
registered tenant get a polite reply and nothing is created.

`/admin/whatsapp` lists every conversation and has a simulator: send a text, voice note, photo
or video as any tenant through exactly the same code, and tap the buttons. Without
`ANTHROPIC_API_KEY` the common household problems in `src/lib/agent-kb.ts` stand in for the
agent, with their causes, fixes and do-it-yourself steps: AC (dripping, smell, noise, won't
start, not cooling), plumbing (no water, heater, blocked toilet or drain, drain smell, cistern,
pressure, mixer, leaks), building (roof leak, damp and mould, cracks and paint, tiles),
fittings (windows, cabinets, curtains, doors and locks), electrical (tripping breaker,
doorbell, sockets, lights, exhaust fans), appliances (washing machine, dishwasher, fridge,
oven) and pests. Anything else is priced as an inspection visit, with a note asking for a
photo or video. The same list goes into the Claude prompt as a reference.

To connect a real number: in Meta for Developers, create an app with the WhatsApp product. For
a test, Meta's free test number works straight away: add your own phone under "To" as a
recipient (up to 5 numbers), and add the same phone as a tenant in Ameen. Set the webhook
callback URL to `<APP_URL>/api/whatsapp/webhook`, the verify token to `WHATSAPP_VERIFY_TOKEN`,
subscribe to `messages`, and set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`,
`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY` and `MESSAGING_MODE=live`.

**Approval.** The owner approves finished work or sends it back. The Ameen team can do either on the owner's behalf from the job page. A job not answered within 48 hours is approved automatically (daily job, and whenever the admin or owner home opens). The owner is told in both cases.

**Payments.** Each unit has a monthly rent, service charge and Ameen fee. One
bill per unit per month keeps owner money (rent, service charge) and Ameen money
(fee, paid repairs) on separate lines, while the tenant gets one link for the
total. Reminders go on WhatsApp 3 days before the due date, on the due date,
3 days after, then weekly until paid. A confirmed payment marks the bill paid
and stops the reminders.

**Daily job.** `GET /api/cron/daily` (with `Authorization: Bearer $CRON_SECRET`)
creates today's scheduled jobs, creates the month's bills, and sends due
reminders. Run it once a day, for example 8:00 Riyadh time.

## Languages

Arabic (default, right to left) and English (left to right) on every screen.
All text lives in `src/i18n/ar.json` and `src/i18n/en.json`. To add Urdu or
Bengali: add `ur.json` or `bn.json` with the same keys, add one line to
`src/i18n/config.ts`, and run `npm run i18n:check`. Layouts use logical CSS
(`ms-`, `pe-`, `start`, `end`) so they flip with the language.

## Going live checklist

- [ ] PostgreSQL in a Saudi cloud region (PDPL); switch `provider` in `prisma/schema.prisma`
- [ ] Photo storage: replace `saveFile` in `src/lib/storage.ts` with a Saudi-region object store
- [ ] SMS provider for sign-in codes (`sendOtp` in `src/lib/messaging.ts`)
- [ ] Meta WhatsApp Business verification and an approved `payment_reminder` template
- [ ] Voice and video reports: set `ANTHROPIC_API_KEY` and `ELEVENLABS_API_KEY` (optional: `ANTHROPIC_MODEL`, `ELEVENLABS_STT_MODEL`). Recordings are sent to Anthropic and ElevenLabs for processing; check this against PDPL and mention it in the privacy policy
- [ ] WhatsApp agent: Ameen's WhatsApp number, then the webhook settings under "WhatsApp agent" above; replace the placeholder material prices on `/admin/prices`
- [ ] Payment gateway merchant account (Moyasar is wired in; set `PAYMENT_GATEWAY=moyasar`)
- [ ] Decide where collected owner money settles (check with an accountant)
- [ ] Schedule the daily job and set `CRON_SECRET`
- [ ] Set `MESSAGING_MODE=live` so codes are no longer shown on screen
- [ ] Lead emails: set `RESEND_API_KEY` (Resend account signed up with the team inbox). Every landing page request is emailed to `LEAD_EMAIL` (default tryameen.sa@gmail.com); to send from your own domain, verify it in Resend and set `EMAIL_FROM`

## Stack

Next.js 15 (app router, server actions), TypeScript, Tailwind CSS 4, Prisma,
SQLite for development and PostgreSQL for production, installable as a PWA.

## Host a demo (Railway)

The repo includes a `Dockerfile` and `railway.json`. Data (the SQLite database
and uploaded photos) lives on a volume at `/data`, and demo data is added on
the first start only.

1. On railway.com, sign in with GitHub, then **New Project → Deploy from GitHub repo → engalimj/Ameen**.
2. Right-click the service → **Attach volume**, mount path `/data`.
3. In **Variables**, add:
   - `SEED_DEMO=true`
   - `MESSAGING_MODE=console` (shows sign-in codes on screen, for demos only)
   - `ALLOW_MOCK_PAYMENTS=true` (test checkout, no real money)
   - `CRON_SECRET=<any long random text>`
   - `APP_URL=https://<your domain>` (fill in after step 4)
4. **Settings → Networking → Generate domain**, then set `APP_URL` to it.

Because sign-in codes show on screen in demo mode, don't put real tenant data
on the demo. For the live version, move to PostgreSQL in a Saudi region and
turn off `MESSAGING_MODE=console` and `ALLOW_MOCK_PAYMENTS`.
