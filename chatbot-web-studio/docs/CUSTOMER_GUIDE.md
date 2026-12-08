# Managing the Bot: Client Guide

Everything a client sees in the bot is stored in your Google Sheet. Edit a cell, and within a few minutes the bot uses the new wording — no developer needed.

## Spreadsheet Tabs

The bot automatically creates these tabs and fills them with default content on first startup.

| Tab | What it contains | What you can edit |
|---|---|---|
| **Texts** | Every bot message | Message text; Lead heading (how the question is labeled on the manager's lead card) |
| **Buttons** | All button labels | Button label; Prompt after click (what the bot asks after "Other"); Bot reply after click (short reply shown right after pressing the button) |
| **Portfolio** | Work samples grouped by industry | Everything: add or remove cards, edit titles, descriptions, and links |
| **Settings** | Studio contacts, privacy policy URL, system messages | Value; the Hint column explains where each phrase appears in the bot |
| **Estimates** | Rules for the project brief shown to clients after submitting a lead | Min days, Max days, Included work, Project type |
| **Leads** | Incoming leads written by the bot | Nothing: this is a log. You can sort and filter it |

**Do not edit ID columns** (Step ID, Button ID, Key, Rule ID): the bot uses them to match each text to its place in the flow. The sheet will warn you if you try to change them.

## Writing Texts

- Write plain text, without HTML tags or Markdown asterisks. Emojis are fine.
- To add a line break inside a cell, press **Ctrl+Enter** (on Mac, **Cmd+Enter**).
- **Empty cell = default text.** Clearing a cell restores the built-in wording.
- If you delete an entire row, the bot will restore it with the default text on the next sync.

### Placeholders

You can insert Latin-letter placeholders in curly braces, which the bot replaces automatically:

| Placeholder | Replaced with | Where it works |
|---|---|---|
| `{name}` | Client's name | Final screen after submitting a lead |
| `{telegram}`, `{phone}`, `{email}` | Studio contacts from the **Settings** tab | Any text |
| `{privacy_link}` | "Privacy Policy" link | Any text; URL is set in **Settings** under key `privacy_url` |
| `{delivery_status}` | Status phrase ("forwarded to a specialist" or "will be forwarded shortly") | Final screen |
| `{cards}` | List of portfolio projects for the selected industry | Portfolio screens |

A typo in a placeholder (for example, `{nmae}`) will not break the bot: that specific row is skipped and the bot reports it (see below).

## Portfolio

- **Industry** is chosen from a dropdown: `build` — construction, `repair` — renovation, `industry` — manufacturing, `auto` — automotive, `experts` — experts & specialists, `food` — food & delivery, `sport` — sports & leisure.
- **Order** — display order of the card within its industry.
- **Website URL** — turns the project title into a clickable link.
- **Screenshot URL** — adds a "screenshot" link next to the title. Any public image link works (for example, a Google Drive link with "Anyone with the link" access).
- All URLs must start with `https://`.
- If all cards are deleted, the bot falls back to the built-in sample portfolio.

## Estimates

After submitting a lead, the client receives a brief: project type, scope of the first stage, and an estimated timeline in business days. The timeline is calculated from a base rule for the project type (for example, "Online store: 20–30 days") plus add-ons for selected options (for example, "ERP/CRM integration: +5–10 days").

The "When applied" column is a hint filled in automatically by the bot. Adjust the day ranges and wording so the bot promises only what the studio can deliver. The brief intentionally excludes prices — it covers only scope and timeline.

## Applying Changes

- **Automatically:** the bot checks the spreadsheet roughly every 3 minutes.
- **Immediately:** send `/reload` to the bot (works only for the owner). The bot replies with a report:
  - `✅ Changes from the spreadsheet have been applied.` — everything is valid;
  - `Not applied:` list — rows with errors, showing the tab name, row number, and reason. All other valid edits are already live.

A mistake in the spreadsheet never breaks the bot: invalid rows are simply skipped. If Google Sheets is temporarily unreachable, the bot continues running on the last successfully applied texts.

## What Cannot Be Changed via the Spreadsheet

You cannot add or remove questions/buttons or reorder the flow from the spreadsheet: that is the scenario structure, which lives in code. Through the spreadsheet you control wording, contacts, portfolio items, and timeline estimates.

## Leads

Every lead is delivered to two places:

1. **Manager chat** — a card with contact details, a one-click WhatsApp link, the client's Telegram handle/link, all answers, and a priority tag:
   - 🔥 **Hot** — the client has materials and a clear scope;
   - ⚡ **Standard**;
   - ❄️ **Consultation needed** — the client frequently answered "not sure".

   Priority reasons and the timeline estimate shown to the client are displayed right on the card. Uploaded specification files follow as separate messages.
2. **Leads tab** — a row with the timestamp, contacts, priority, estimate, and answers.

If Telegram or Google Sheets is temporarily unavailable, the lead is never lost: the bot stores it locally and retries delivery automatically.

**Free-form client messages.** If a client sends a text message from the main menu, the contacts screen, or after submitting a lead, it is forwarded to the manager along with a link to reply.

## Owner Commands

| Command | What it does |
|---|---|
| `/reload` | Apply changes from the spreadsheet immediately and return a status report |
| `/testlead` | Send a test lead to verify delivery to both the manager chat and the spreadsheet. In the **Leads** tab its `Test` column is set to `yes` so you can filter test rows out when counting leads |
| `/admin` | List available admin commands |
