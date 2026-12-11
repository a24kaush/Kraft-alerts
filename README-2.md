# Stale job and breakdown alerts (Telegram)

Every 15 minutes (9 am to 10 pm India time) it checks running jobs. A job with no quantity update for 2 hours is sent to a Telegram group, then repeated every 2 hours until it is updated. Paused jobs are ignored.

A job paused with the reason Breakdown is sent right away (next 15-minute check), repeated every 2 hours while it lasts, and a "Back running" message with the duration is sent when it resumes.

## Setup (about 20 minutes)
1. Telegram: open @BotFather, send /newbot, copy the bot token. Create a group with you and the department head, add the bot, send any message in the group.
2. Chat id: open https://api.telegram.org/bot<TOKEN>/getUpdates and copy the number after "chat":{"id": (group ids start with -).
3. Firebase: Project settings, Service accounts, Generate new private key. Keep the .json file.
4. GitHub: new private repo, upload everything in this folder (keep the .github folder).
5. Repo Settings, Secrets and variables, Actions, add three secrets:
   - FIREBASE_SERVICE_ACCOUNT: paste the whole .json file
   - TELEGRAM_BOT_TOKEN
   - TELEGRAM_CHAT_ID
6. Actions tab, Stale job alert, Run workflow to test. "Running N · stale to report M" in the log means it works.

## Change the settings
Add repository variables or edit the workflow env: STALE_HOURS (2), REPEAT_HOURS (2), WINDOW_START (9), WINDOW_END (22).

## Notes
- No change to the tracker app or Firestore rules (the checker uses the admin key). It keeps its state in one document, config/staleAlerts.
- GitHub can start a scheduled run a few minutes late.
- Keep the service account key private. Never put it in index.html.
