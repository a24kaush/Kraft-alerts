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

## Daily production report
- `report.mjs` + `.github/workflows/daily.yml` send the previous day's report at about 9:00 IST.
- Output per machine vs `dailyTarget` from the Machines tab. A job that spans days is split by running hours (pauses excluded).
- Test: Actions > Daily production report > Run workflow. Enter a date (YYYY-MM-DD) to send that day's report.

## Weekly and monthly reports
- `weekly.yml`: Monday about 9:00 IST, previous Monday to Sunday. `monthly.yml`: 1st of the month about 9:00 IST, previous month.
- Target = machine daily target × working days. Saturday is off (see `workDays` in `lib.mjs`). Production made on a Saturday still counts.
- Manual test: Actions > the workflow > Run workflow. Weekly: enter a Monday date. Monthly: enter the 1st of a month.

## Material / operator alerts and 2-hour update
- Pauses with reason Breakdown, No paper / material, No operator alert once when they start, and "Back running" when they end. Other reasons are ignored.
- Every REPEAT_HOURS (2) between 9:00 and 22:00 IST an "Update" message lists everything open (breakdown, no material, no operator, stale jobs), or "All running fine" if nothing is open.

## Made / Given / Preset
- Reports show made / given / preset (% of given · % of preset).
- Made: quantity produced, split across days by running hours.
- Given: the full job target, counted on the day the job started. A job stopped early counts only what it made.
- Preset: machine daily target (× working days for weekly/monthly).

## Operator updates (every 90 minutes) and pairing
- In the tracker: Manpower, People. Tick Alerts on a person. A code shows next to the name.
- The person opens the bot on their phone and sends `/start CODE`. The next check (within 15 minutes) pairs them and replies "Paired · NAME". The tracker then shows Paired.
- At 10:30, 12:00, 1:30, 3:00, 4:30, 6:00, 7:30 and 9:00 pm IST (Monday to Friday and Sunday, never Saturday) each paired person gets one message for the machines they are ticked on today, with each running job, quantity, time since last update and a "stale" mark after 60 minutes (OP_STALE_MIN).
- If nobody ticked on a machine is paired, the machine's named operator is used if their name matches a paired person on the People list. Otherwise only the group digest covers it.
- Paused and idle machines are not listed. Nothing is sent if there is nothing to report.
- State is kept in config/telegram (chat ids, update offset, last slot sent). No change to Firestore rules or workflows.
