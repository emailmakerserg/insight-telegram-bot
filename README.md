<h1 align="center">Web Studio Telegram Bot</h1>

<p align="center">
  Lead-generation and interactive consultation Telegram bot with a no-code Google Sheets CMS, automatic project estimation, lead prioritization, and durable outbox delivery.
</p>

![Web Studio Telegram Bot preview](docs/bot-preview.png)
<p align="center"><sub>Client qualification flow with inline keyboards &amp; instant brief (left) and prioritized manager lead card + Google Sheets sync (right)</sub></p>

## Highlights

- **Data-driven scenario engine:** 59 steps and 264 buttons across New Website, Redesign/Improvements, SEO & Paid Ads, Portfolio, and Contacts flows — completely decoupled from Telegram transport.
- **No-code Google Sheets CMS:** edit bot copy, button labels, portfolio cards, studio contacts, and timeline estimates directly in Google Sheets and apply changes live with `/reload`.
- **Automatic brief & lead scoring:** clients receive a tailored project summary and timeline estimate; managers receive a prioritized lead card with explicit scoring reasons.
- **Reliable delivery (Outbox pattern):** leads are persisted to disk first and retried automatically if Telegram or Google Sheets is temporarily unreachable.
- **Tested end-to-end:** 114 automated tests on Node's built-in `node:test` runner covering every branch, validator invariant, CMS overlay, and delivery retry path.

## Documentation

| Topic | Document |
|---|---|
| Bot overview, quick start, and architecture | [chatbot-web-studio/README.md](chatbot-web-studio/README.md) |
| Step-by-step VPS deployment guide | [chatbot-web-studio/docs/DEPLOY_VDS.md](chatbot-web-studio/docs/DEPLOY_VDS.md) |
| Client guide: managing copy, portfolio, and estimates via Google Sheets | [chatbot-web-studio/docs/CUSTOMER_GUIDE.md](chatbot-web-studio/docs/CUSTOMER_GUIDE.md) |
