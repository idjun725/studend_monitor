# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project layout

Three-part student-monitoring prototype.

- [backend/](backend/) — FastAPI server. Verifies student identity via Google OAuth, matches reported URLs against a Firestore-stored blocklist, and writes both raw events and blocklist-hit alerts.
- [extension/](extension/) — Chrome MV3 extension. Student signs in via `chrome.identity.getAuthToken`; background worker reports the active tab every 10s with a Bearer token.
- [dashboard/](dashboard/) — Static teacher dashboard. Reads `alerts` from Firestore in real time via the Firebase Web SDK; talks to the backend for the blocklist editor and per-student activity.

## Running end-to-end

The three components only make sense together. There are no tests, lint, or build step.

**Backend** (from [backend/](backend/)):
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:GOOGLE_APPLICATION_CREDENTIALS = "path\to\firebase-sa.json"
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
Auth is per-request via Google access token; there is no shared `API_KEY` env var.

**Extension**: load [extension/](extension/) as an unpacked MV3 extension, open its options page, enter the backend URL, then click "Sign in with Google". You must first fill in `oauth2.client_id` in [manifest.json](extension/manifest.json) with an OAuth Client ID registered in Google Cloud Console for *this extension's ID* (Chrome generates the ID from the unpacked folder).

**Dashboard**: open [dashboard/index.html](dashboard/index.html) in a browser. You must first fill in the `firebaseConfig` object in [app.js](dashboard/app.js) with the project's Web app config — until then, the real-time alerts panel stays empty (the rest of the dashboard still works via the backend).

## Architecture notes that aren't obvious from one file

**Identity flow**: an earlier prototype trusted a client-supplied `student_id`, which let any student impersonate any other. Now [backend/main.py](backend/main.py) `verify_google_token` calls `https://www.googleapis.com/oauth2/v3/userinfo` with the request's Bearer token and uses the verified email as the document key under `students/{email}/events`. The extension never sends `student_id` in the body — it's derived server-side. This is a userinfo round-trip on every `/report`; fine for the demo cadence (10s/student) but add a small in-memory cache before scaling up.

**Two write paths, one trust boundary**: only the backend writes to Firestore (`events`, `alerts`, `config/blocklist`). The dashboard *reads* `alerts` directly via the Web SDK (`onSnapshot` in [dashboard/app.js](dashboard/app.js)) but goes through `/blocklist` to edit. This keeps the Firestore security model simple: read-open for the demo, no client writes.

**Ghost parent documents**: `/report` only writes to the `events` subcollection, so the parent `students/{email}` is a ghost doc with no fields. `/students` therefore uses `list_documents()` (not `.stream()`) so those ghosts still appear in the listing.

**Blocklist matching** is case-insensitive substring against the URL ([backend/main.py](backend/main.py) `match_pattern`). `youtube.com` matches `https://www.youtube.com/...`. Don't switch to regex without also updating the dashboard textarea hint — a teacher typing patterns expects literal substrings.

**Firestore schema** (created implicitly on first write):
```
students/{email}/events/{auto_id}     { url, title, timestamp }
config/blocklist                      { patterns: [string, ...] }
alerts/{auto_id}                      { student_id, url, title, pattern, timestamp }
```
`timestamp` is an ISO-8601 **string**, and `order_by('timestamp', DESCENDING)` relies on lexicographic sort. Don't change the format without updating queries in both [backend/main.py](backend/main.py) and [dashboard/app.js](dashboard/app.js).

**Known demo-scope gaps** (intentional):
- `/students`, `/blocklist`, `/alerts` have no auth — anyone who can reach the backend can read student activity and edit the blocklist.
- Firestore rules are assumed open enough to let the dashboard read `alerts`. For real use, gate everything behind a teacher OAuth check + a teacher allowlist.
- MV3 service-worker suspension means `setInterval` in [extension/background.js](extension/background.js) is best-effort; for reliable cadence use `chrome.alarms`.

## Important context from README

From [README.md](README.md): "This is a prototype for testing only. Obtain consent and legal approval before deploying in real environments." Any change that makes the system harder to disclose, consent to, or turn off is a regression for this project's purpose.
