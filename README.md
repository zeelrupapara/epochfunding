# EPOCH Funding

Website for www.epochfunding.net. Static HTML pages (the December 2026 redesign
supplied by the client) plus one Vercel serverless function that delivers the
contact-page inquiry form by email.

## Layout

- `index.html`, `about/`, `solutions/`, `industries/`, `funding-examples/`,
  `resources/`, `blog/`, `contact/`, … — one `index.html` per route
- `styles.css`, `images/`, `icon.png` — shared assets
- `api/inquiry.js` — POST handler for the inquiry form (Resend)
- `sitemap.xml`, `robots.txt`, `404.html`
- `vercel.json` — clean URLs, no trailing slash, headers

## Local preview

```bash
npm run dev            # http://127.0.0.1:3200
INQUIRY_DRY_RUN=1 npm run dev   # form posts succeed without sending email
```

## Deploy

Pushing to `main` deploys to Vercel. The project needs these environment
variables:

| Variable | Purpose |
|---|---|
| `RESEND_API_KEY` | required; same Resend account used by epochfinancial.com |
| `INQUIRY_TO_EMAIL` | optional, comma-separated recipients (default `tatenhan@epochfinancial.com`) |
| `INQUIRY_FROM_EMAIL` | optional verified sender (default `EPOCH Funding <noreply@epochfinancial.com>`) |
