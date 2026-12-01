# Going live: custom domain and WhatsApp

The app runs on Railway from this repository (`Dockerfile`, `railway.json`); every
merge to `main` deploys. This guide adds a custom domain and turns on WhatsApp for
sign-in codes and payment reminders. **Secrets (tokens, API keys) go only in
Railway → Variables, never in the repository.**

## 1. Custom domain

1. Buy the domain (for example at Cloudflare or Namecheap; a `.sa` domain needs a
   commercial registration and a SaudiNIC-accredited registrar).
2. Railway → the service → **Settings → Networking → Custom Domain** → enter the
   domain (for example `ameen.example` and `www.ameen.example`).
3. Railway shows a **CNAME** record (and a TXT record to verify ownership). Add
   them at the registrar's DNS. For the bare domain, use a registrar that supports
   CNAME flattening / ALIAS (Cloudflare does); otherwise point the bare domain to
   `www` with a redirect.
4. Wait until Railway shows the domain as active with a certificate (minutes to a
   few hours).
5. Set `APP_URL=https://<domain>` in Railway → Variables. Payment links and
   WhatsApp messages use it.

## 2. Production variables

| Variable | Value | Notes |
| --- | --- | --- |
| `APP_URL` | `https://<domain>` | |
| `MESSAGING_MODE` | `live` | Stops showing sign-in codes on screen. Set it only after WhatsApp works (step 3), or nobody can sign in. |
| `SEED_DEMO` | remove | Demo data is added only to an empty database, but don't keep it on for production |
| `ALLOW_MOCK_PAYMENTS` | remove | Until a real gateway (`PAYMENT_GATEWAY=moyasar`, `MOYASAR_SECRET_KEY`) is set up |
| `CRON_SECRET` | long random text | Call `GET /api/cron/daily` daily at 08:00 Riyadh with `Authorization: Bearer <CRON_SECRET>` (Railway cron service or cron-job.org) |
| `RESEND_API_KEY`, `EMAIL_FROM` | from Resend | To send from the domain, verify it in Resend (adds DNS records) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | from Meta | Step 3 |
| `WHATSAPP_OTP_TEMPLATE` | optional | Defaults to `ameen_login_code` |

Before real tenants use it, remove the demo accounts (sample numbers 0500000001
to 0500000006) and add the real admin number.

## 3. WhatsApp Cloud API

### Test phase (Meta's free test number)

1. business.facebook.com: create the Ameen business portfolio.
2. developers.facebook.com → **My Apps → Create App** → type **Business** → add
   the **WhatsApp** product, linked to the Ameen portfolio.
3. **WhatsApp → API Setup**: Meta gives a free **test sender number** and its
   **Phone number ID**. Under "To", add up to 5 recipient numbers (yours and the
   team's) and confirm each with the code WhatsApp sends.
4. Token: the temporary token on that page lasts 24 hours. For a lasting one:
   Business settings → **Users → System users** → add an admin system user →
   assign the app and the WhatsApp account → **Generate token** with
   `whatsapp_business_messaging` and `whatsapp_business_management`, no expiry.
5. **WhatsApp → Message templates**, create two:
   - `ameen_login_code`, category **Authentication**, languages Arabic (`ar`) and
     English (`en`), "Copy code" button. Meta writes the body text.
   - `payment_reminder`, category **Utility**, languages `ar` and `en`, body with
     6 variables in this order: name, unit, period, amount, due date, pay link.
6. Railway → Variables: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, then
   `MESSAGING_MODE=live`. Sign in with a number that is both a recipient in step 3
   and a user in Ameen: the code arrives on WhatsApp.

The test sender can only message the recipients listed in step 3.

### Ameen's own number

A number registered on the Cloud API can't stay on the WhatsApp or WhatsApp
Business phone app at the same time. Use a number that isn't on WhatsApp, or
delete its WhatsApp account first.

1. **WhatsApp → API Setup → Add phone number**: display name "Ameen", verify by
   SMS or call.
2. Complete **Business verification** in the business portfolio (commercial
   registration) to lift the sending limits and the recipient list.
3. Templates belong to the WhatsApp account, so they carry over.
4. Replace `WHATSAPP_PHONE_ID` with the new number's ID in Railway. Nothing else
   changes.

## 4. Before launch

- Run the landing page pre-launch checklist (`docs/landing-page/README.md`) on the
  live domain, in Arabic and English.
- The database is SQLite on the Railway volume, outside Saudi Arabia. Fine for a
  pilot; before storing real tenants' data at scale, move to PostgreSQL in a Saudi
  region (PDPL). Get the privacy policy and terms reviewed for the live domain.
