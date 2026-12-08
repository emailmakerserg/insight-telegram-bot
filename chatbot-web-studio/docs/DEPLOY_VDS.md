# Deploying to a VPS: Step-by-Step Guide

Instructions for a clean Ubuntu 24.04 server (22.04 works as well). Run commands over SSH as `root` or via `sudo`. Takes about 20 minutes.

The bot polls Telegram directly (long polling), so you do not need a domain, SSL certificate, or any open ports other than SSH.

> **Run only one instance per bot.** Before starting the bot on the server for the first time, stop any local copy running on your computer (`Ctrl+C`), otherwise Telegram will reject the second instance with a `409` conflict error.

## 1. Server

1 vCPU, 1 GB RAM, and 10 GB of disk space are more than enough. Choose a server region that complies with your local data-residency requirements.

Connect to the server:

```bash
ssh root@<server-ip>
```

**Verify that the server can reach Telegram right away.** Some hosting providers block `api.telegram.org`:

```bash
curl -sS -m 10 -o /dev/null -w "%{http_code}\n" https://api.telegram.org
```

A `302` or `200` response within a second means everything is fine (`302` is the standard redirect from the root of `api.telegram.org` to the documentation, proving Telegram is reachable). A timeout (`Connection timed out`) means Telegram is blocked from this server — see "If the bot fails to start" below.

## 2. System, User, and Firewall

Update the system and install required packages:

```bash
apt-get update && apt-get upgrade -y && apt-get install -y git curl ufw
```

Create a dedicated user for the bot:

```bash
adduser --disabled-password --gecos "" bot
```

Keep only SSH open:

```bash
ufw allow OpenSSH && ufw --force enable
```

## 3. Node.js 22

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x -o /tmp/nodesource_setup.sh && bash /tmp/nodesource_setup.sh && apt-get install -y nodejs
```

Verify that the version is 22 or newer:

```bash
node -v
```

## 4. Code

Clone the repository (if it is private, authenticate using a personal access token or deploy key):

```bash
git clone <repo-url> /opt/insight-telegram-bot && chown -R bot:bot /opt/insight-telegram-bot
```

Build as the `bot` user:

```bash
sudo -u bot -H bash -c 'cd /opt/insight-telegram-bot/chatbot-web-studio && npm ci && npm run build && npm prune --omit=dev'
```

`npm prune --omit=dev` removes development dependencies that are not needed on the server. Do not run it on your local development machine.

## 5. Configuration

Create `.env` with the same values you use locally:

```bash
sudo -u bot nano /opt/insight-telegram-bot/chatbot-web-studio/.env
```

```ini
BOT_TOKEN=<token from @BotFather>
ADMIN_CHAT_ID=<your Telegram user ID>
MANAGER_CHAT_ID=
GOOGLE_SCRIPT_WEBAPP_URL=https://script.google.com/macros/s/<deployment-id>/exec
WEBHOOK_SECRET=<secret from setup() in Apps Script>
```

Each line must be `KEY=value`, with the key written only once. A common mistake is pasting the whole copied line after `BOT_TOKEN=`, producing `BOT_TOKEN=BOT_TOKEN=…`, which the bot rejects.

Save with `Ctrl+O`, `Enter`, and exit with `Ctrl+X`. Restrict permissions so other users on the server cannot read `.env`:

```bash
chmod 600 /opt/insight-telegram-bot/chatbot-web-studio/.env
```

Verify the token — Telegram should recognize the bot. Reading the token from `.env` keeps it out of shell history:

```bash
curl -sS -m 10 "https://api.telegram.org/bot$(grep '^BOT_TOKEN=' /opt/insight-telegram-bot/chatbot-web-studio/.env | cut -d= -f2-)/getMe"
```

`{"ok":true,"result":{..."username":"your_bot"...}}` confirms the token is valid. `401 Unauthorized` means the token is wrong or revoked.

## 6. Systemd Service

Create the service unit file:

```bash
nano /etc/systemd/system/studio-bot.service
```

```ini
[Unit]
Description=Web Studio Telegram Bot
After=network-online.target
Wants=network-online.target

[Service]
User=bot
WorkingDirectory=/opt/insight-telegram-bot/chatbot-web-studio
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=15

[Install]
WantedBy=multi-user.target
```

Enable and start the service (including automatic start on reboot):

```bash
systemctl daemon-reload && systemctl enable --now studio-bot
```

## 7. Verification

Watch live logs (exit with `Ctrl+C`):

```bash
journalctl -u studio-bot -f
```

Within a few seconds you should see two lines:
- `"kind":"sheets_synced"` — the spreadsheet was read;
- `"kind":"bot_started"` — the bot connected to Telegram.

Then test in Telegram:
1. Send `/testlead` — the bot replies with a delivery report, and the test lead arrives in the manager chat and in the **Leads** sheet.
2. Send `/start` — walk through any branch as a client.

If something goes wrong, check the logs first: entries with `"type":"fail"` explain the cause.

## 8. Day-to-Day Operations

Check status and restart:

```bash
systemctl status studio-bot
```

```bash
systemctl restart studio-bot
```

**Deploy updates.** The simplest method is pushing directly from the developer's machine over SSH. Committed code goes straight from local git to the server — no remote Git credentials are needed on the server. The script builds the bot, restarts the service, and prints the latest logs. Run from `chatbot-web-studio`:

```bash
scripts/deploy-vds.sh root@<server-ip>
```

The default SSH key is `~/.ssh/id_ed25519`; pass a different key path as the second argument.

Alternatively, pull directly from your Git remote on the server:

```bash
sudo -u bot -H bash -c 'cd /opt/insight-telegram-bot && git pull && cd chatbot-web-studio && npm ci && npm run build && npm prune --omit=dev' && systemctl restart studio-bot
```

Stop the bot:

```bash
systemctl stop studio-bot
```

## 9. Lead Backups

`data/` stores client sessions and one JSON file per lead with its delivery state — this is the local lead archive. Set up a daily backup with 14-day retention:

```bash
printf '#!/bin/sh\ntar czf /var/backups/studio-bot-$(date +%%F).tgz -C /opt/insight-telegram-bot/chatbot-web-studio data\nfind /var/backups -name "studio-bot-*.tgz" -mtime +14 -delete\n' > /etc/cron.daily/studio-bot-backup && chmod +x /etc/cron.daily/studio-bot-backup
```

## If the bot fails to start

While troubleshooting, stop the service so it does not keep restarting every 15 seconds:

```bash
systemctl stop studio-bot
```

Inspect the latest log lines:

```bash
journalctl -u studio-bot -n 30 --no-pager
```

| Log message | Cause | Action |
|---|---|---|
| `.env configuration: …` | Invalid `.env` entry; the message names the variable | Fix the line and run `systemctl start studio-bot` |
| `cannot reach Telegram API (ETIMEDOUT)` | Server cannot reach `api.telegram.org` (network/provider block) | See below |
| `Telegram responded with error 401` or `404` | Invalid `BOT_TOKEN` | Copy the token from `@BotFather` again |
| `409: Conflict` | Another instance of the bot is already running (e.g., locally) | Stop the other instance |

### Telegram is unreachable from the server

Test IPv4 and IPv6 separately:

```bash
curl -4 -sS -m 10 -o /dev/null -w "%{http_code}\n" https://api.telegram.org
```

```bash
curl -6 -sS -m 10 -o /dev/null -w "%{http_code}\n" https://api.telegram.org
```

If neither responds, there are three workarounds (from simplest to most involved):

1. **Ask your hosting provider** whether outbound access to `api.telegram.org` can be opened.
2. **Use a server in another region** where Telegram is reachable directly.
3. **Use a Bot API reverse proxy.** Keep the bot on the original server and route Telegram API requests through your own server with a domain and SSL certificate using nginx:

   ```nginx
   server {
       listen 443 ssl;
       server_name tg.example.com;
       ssl_certificate     /etc/letsencrypt/live/tg.example.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/tg.example.com/privkey.pem;
       location / {
           proxy_pass https://api.telegram.org;
           proxy_set_header Host api.telegram.org;
           proxy_ssl_server_name on;
       }
   }
   ```

   Add `TELEGRAM_API_ROOT=https://tg.example.com` to `.env` and restart the service. Because the proxy sees your bot token, only use a server you control.

### If the bot token is leaked in logs or chat

In `@BotFather`: `/mybots` → select your bot → **API Token** → **Revoke current token**. Put the new token into `.env` everywhere the bot runs and restart the service (`systemctl restart studio-bot`). The bot reads `.env` only on startup. The bot username and existing users are preserved.
