from fastapi import FastAPI, Request, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
import httpx
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime
from typing import Optional, List
import uvicorn

app = FastAPI()

# Dashboard is a static page loaded from file:// or another origin during the
# demo — allow all origins so /students, /blocklist, /alerts work from there.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

if not firebase_admin._apps:
    cred_path = os.environ.get('GOOGLE_APPLICATION_CREDENTIALS')
    if cred_path:
        cred = credentials.Certificate(cred_path)
        firebase_admin.initialize_app(cred)
    else:
        firebase_admin.initialize_app()

db = firestore.client()

GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"
BLOCKLIST_DOC = ("config", "blocklist")


async def verify_google_token(request: Request) -> str:
    """Verify the Bearer token via Google's userinfo endpoint, return the email."""
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="missing bearer token")
    token = auth.split(" ", 1)[1].strip()
    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {token}"},
        )
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="invalid google token")
    data = resp.json()
    email = data.get("email")
    if not email or not data.get("email_verified", False):
        raise HTTPException(status_code=401, detail="email not verified")
    return email


def load_blocklist() -> List[str]:
    doc = db.collection(BLOCKLIST_DOC[0]).document(BLOCKLIST_DOC[1]).get()
    if not doc.exists:
        return []
    return doc.to_dict().get("patterns", []) or []


def match_pattern(url: str, patterns: List[str]) -> Optional[str]:
    """Return the first substring pattern that matches the URL, else None."""
    url_lower = url.lower()
    for p in patterns:
        if p and p.lower() in url_lower:
            return p
    return None


class Report(BaseModel):
    url: str
    title: Optional[str] = None
    timestamp: Optional[str] = None


class Blocklist(BaseModel):
    patterns: List[str]


@app.post("/report")
async def report(r: Report, email: str = Depends(verify_google_token)):
    ts = r.timestamp or datetime.utcnow().isoformat()
    event = {"url": r.url, "title": r.title, "timestamp": ts}
    db.collection("students").document(email).collection("events").add(event)

    matched = match_pattern(r.url, load_blocklist())
    if matched:
        db.collection("alerts").add({
            "student_id": email,
            "url": r.url,
            "title": r.title,
            "pattern": matched,
            "timestamp": ts,
        })
    return {"status": "ok", "matched": matched}


@app.get("/students")
async def list_students():
    # list_documents() returns ghost parent docs too — needed because /report only
    # writes to the events subcollection and never materializes students/{email}.
    students = []
    for ref in db.collection("students").list_documents():
        events_q = (
            ref.collection("events")
            .order_by("timestamp", direction=firestore.Query.DESCENDING)
            .limit(20).stream()
        )
        events = [e.to_dict() for e in events_q]
        students.append({"student_id": ref.id, "events": events})
    return students


@app.get("/blocklist")
async def get_blocklist():
    return {"patterns": load_blocklist()}


@app.post("/blocklist")
async def set_blocklist(b: Blocklist):
    patterns = [p.strip() for p in b.patterns if p and p.strip()]
    db.collection(BLOCKLIST_DOC[0]).document(BLOCKLIST_DOC[1]).set({"patterns": patterns})
    return {"patterns": patterns}


@app.get("/alerts")
async def list_alerts(limit: int = 50):
    q = (
        db.collection("alerts")
        .order_by("timestamp", direction=firestore.Query.DESCENDING)
        .limit(limit).stream()
    )
    return [a.to_dict() | {"id": a.id} for a in q]


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
