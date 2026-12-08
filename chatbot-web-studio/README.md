# Web Studio Telegram Bot

A Telegram bot for a web studio that collects leads for new websites, website improvements, and promotion, showcases the studio portfolio, and shares contact details. The client can edit all copy, contacts, portfolio cards, and timeline estimates in Google Sheets without touching code.

- **Built-in scenario:** 59 steps and 264 buttons covering "New Website" (e-commerce, services, hybrid, multi-section hub), "Website Improvement", "Promotion", "Portfolio", "Contacts", and a shared final contact block.
- **Automated brief & lead scoring:** after submitting a lead, the client receives a project brief (project type, scope of work, and estimated timeline in business days), while the manager receives a priority rating with reasons.
- **Reliable lead delivery:** leads are sent to the manager chat and logged to the **Leads** sheet. If Telegram or Google Sheets is temporarily unavailable, the bot retries automatically via a disk-backed Outbox.
- **Client guide:** [docs/CUSTOMER_GUIDE.md](docs/CUSTOMER_GUIDE.md).

## Quick Start

Requires Node.js 22 or newer.

```bash
npm ci
```

Copy `.env.example` to `.env` and fill in the values:

| Variable | Where to get it |
|---|---|
| `BOT_TOKEN` | Create a bot via [@BotFather](https://t.me/BotFather) |
| `ADMIN_CHAT_ID` | Your Telegram user ID (e.g., via [@userinfobot](https://t.me/userinfobot)). Only this ID can run `/reload` and `/testlead` |
| `MANAGER_CHAT_ID` | Optional: target chat for lead cards. For a group, add the bot as the owner (`ADMIN_CHAT_ID`) and the bot will post the group's ID directly in the chat (group IDs start with `-100`) |
| `GOOGLE_SCRIPT_WEBAPP_URL`, `WEBHOOK_SECRET` | Optional: Google Sheets CMS integration (see below) |

```bash
npm run dev
```

Without Google Sheets configured, the bot runs in standalone mode using the built-in scenario, delivering leads to the manager chat and archiving them under `data/leads/`.

## Connecting Google Sheets

1. Create a Google Sheet, open **Extensions → Apps Script**, and paste the contents of [google-apps-script.js](google-apps-script.js).
2. Select the `setup` function and click **Run**. Copy the secret printed in the Execution log into `WEBHOOK_SECRET`.
3. Click **Deploy → New deployment → Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Put the **full Web App URL** (`https://script.google.com/macros/s/AKfycb…/exec`, not just the deployment ID) into `GOOGLE_SCRIPT_WEBAPP_URL`.
4. Restart the bot. It will automatically create and populate the **Texts**, **Buttons**, **Portfolio**, **Settings**, and **Estimates** tabs. The **Leads** tab is created when the first lead arrives.
5. Send `/testlead` to the bot: a test lead should appear in both the manager chat and the **Leads** tab.

The Apps Script is scenario-agnostic: sheet names, headers, and rows are pushed by the bot, so new built-in texts appear in the spreadsheet automatically without editing the script. "Anyone" access is safe because every request is authenticated with `WEBHOOK_SECRET`.

## Deployment

See [docs/DEPLOY_VDS.md](docs/DEPLOY_VDS.md) for a step-by-step VPS setup guide (server prep, Node.js, build, `.env`, systemd unit, verification, updates, and backups).

Highlights:
- Uses Telegram long polling — no domain, SSL, or inbound ports required.
- Server build: `npm ci && npm run build && npm prune --omit=dev`, run via `node dist/index.js` under systemd. (`npm prune --omit=dev` removes `tsx` and `typescript`, so run it only on the server; restore locally with `npm ci` if needed.)
- Graceful shutdown on `SIGTERM`: stops accepting new updates and waits for in-flight deliveries to finish.
- **Data** lives in `data/`: `sessions/` holds per-user state, `leads/` holds one file per lead with delivery statuses (include `data/` in backups).
- **Logs** are structured JSON lines on stdout (`journalctl -u studio-bot`): `type` is `start`, `update`, `complete`, or `fail`, and `kind` identifies the event. Client names, phone numbers, and bot tokens are never logged.
- **Single instance per bot:** sessions are stored on disk, and Telegram rejects a second concurrent long-polling client with error `409`.

## Verification

```bash
npm run typecheck
```

```bash
npm test
```

The test suite uses Node's built-in `node:test` runner. Scenario branches are tested end-to-end by driving events from `/start` to lead submission without Telegram. Separate unit tests cover the scenario validator, callback codec, retrying Outbox, Google Sheets sync (seeding, overlays, error handling), manager lead cards, and lead assessment.

## Architecture

```text
src/
├── index.ts                # composition root: tuning constants and object graph in one place
├── types/bot.types.ts      # domain contracts: steps, sessions, events, transition plans, leads
├── data/                   # scenario defined as data
│   ├── steps/*.ts          #   branch step definitions
│   ├── estimates.ts        #   timeline estimation rules
│   ├── priorityRules.ts    #   lead priority rules
│   └── systemTexts.ts      #   system messages and their hints for Google Sheets
├── engine/                 # scenario interpreter, completely decoupled from Telegram
│   ├── transitionDecision.ts  # pure function: (scenario, session, event, time) → plan
│   ├── stepEngine.ts       #   executes plans: effects → session → screens
│   ├── screens.ts          #   renders step text and inline keyboard
│   ├── leadComposer.ts     #   builds a lead draft from the completed path
│   ├── leadAssessment.ts   #   computes client brief and lead priority
│   └── scenarioValidator.ts #  validates scenario on startup and after spreadsheet edits
├── leads/                  # disk-backed Outbox and delivery targets (manager chat, Sheets)
├── cms/                    # Google Sheets gateway, seeding, overlay application, periodic sync
├── transport/              # grammY adapter: updates → events, plans → messages; owner commands
├── storage/                # atomic JSON persistence and file-based session store
└── observability/          # structured milestones, journal, and secret masking
```

**Lifecycle of a single message:**
1. The transport translates a Telegram update into a `TransitionEvent`.
2. `StepEngine` loads the user's session.
3. `TransitionDecision` computes a `TransitionPlan` (next step, state updates, UI actions, side effects). Because it is a pure function, all flows are unit-tested without mocks.
4. Side effects execute: leads go to the Outbox; free-form messages are relayed to the manager.
5. The updated session is saved atomically.
6. Screens and notices are rendered through the transport.

The scenario is stored as declarative data rather than nested `if` chains, transition decisions are separated from execution, external deliveries go through a retrying Outbox, every text-input state has an explicit exit, and all behavioral tuning constants live in `src/index.ts`.

## Extending the Scenario

- **Add a question or button:** add a `StepNode` or option in `src/data/steps/<branch>.ts` and link it via `nextStepId` / `defaultNextStepId`. The validator catches broken links, unreachable steps, oversized callback payloads, and dead-end steps at startup and in tests. New rows appear in Google Sheets automatically.
- **Add a branch:** create a steps file, register it via `indexSteps(...)` in `defaultScenario.ts`, and add a main-menu button with `setBranch`.
- **Conditional logic:** use `condition` on a step to show/skip it based on previous answers, or `visibleIf` on a button.
- **Lead contact fields:** set `leadField` on a step (`name`, `phone`, `messengers`, `time`).
- **Estimation or priority rule:** add a rule entry in `src/data/estimates.ts` or `src/data/priorityRules.ts`.
- **Branch test:** add tests in `src/data/*Branch.test.ts` using `Dialog` from `src/testing/dialog.ts`.

Step and button IDs use ASCII letters, digits, and `_`. Avoid renaming them after launch since Google Sheets maps custom copy by ID.

## Limitations

- Buttons cannot be added or hidden from Google Sheets — only relabeled. Scenario structure lives in code.
- Portfolio screenshots are shown as links rather than image albums.
- A live monitoring dashboard is not included in the MVP; structured milestones are already emitted so a dashboard can be attached as a second journal subscriber.
- Single bot instance per token (see **Deployment**).
