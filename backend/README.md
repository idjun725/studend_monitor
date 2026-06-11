Prototype backend for Student Monitor

## Setup

1. Install dependencies (from repo root with the shared venv activated):

```powershell
..\..\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

2. Set environment variables:

- `GOOGLE_APPLICATION_CREDENTIALS` → path to Firebase service account JSON
  (the backend uses this to talk to Firestore as admin).

The backend verifies student identity by calling Google's userinfo endpoint
with the access token sent by the extension, so no shared API key is needed.

3. Run the server:

```powershell
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## Endpoints

- `POST /report` — extension reports an active tab. Requires
  `Authorization: Bearer <google-access-token>`. Body: `{url, title?, timestamp?}`.
  The student's email comes from Google (not the request body), so a student
  cannot impersonate another by editing the extension.
- `GET /students` — recent events per student (no auth — demo only).
- `GET /blocklist` / `POST /blocklist` — read/write the forbidden URL substring
  list. Body for POST: `{patterns: [string, ...]}`. (No auth — demo only.)
- `GET /alerts?limit=N` — recent blocklist hits (no auth — demo only).

## Firestore layout

```
students/{email}/events/{auto_id}     { url, title, timestamp }
config/blocklist                      { patterns: [string, ...] }
alerts/{auto_id}                      { student_id, url, title, pattern, timestamp }
```

Pattern matching is **case-insensitive substring** match against the URL.
A pattern of `youtube.com` matches `https://www.youtube.com/watch?v=...`.

## Security note

This is a prototype. `/students`, `/blocklist`, and `/alerts` have no auth and
should not be exposed beyond the demo. For real classroom use, gate them
behind a teacher OAuth check and tighten Firestore rules.
