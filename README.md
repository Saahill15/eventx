# HiveOut

College-fest and city-event platform: discover fests, get a free entry pass, register for events, and manage events as an organiser or admin.

```
eventx/
├── backend/                 FastAPI API
│   ├── app/
│   │   ├── main.py       app, CORS, routers, startup seed
│   │   ├── seed.py       first-run data (colleges, sample fests, optional admin/organiser accounts)
│   │   ├── models.py     SQLAlchemy tables
│   │   ├── schemas.py    request/response models and validation
│   │   ├── permissions.py  who can see or manage events and fests
│   │   ├── database.py   engine and session
│   │   ├── auth/         JWT tokens and login dependencies
│   │   └── routes/       one module per area (auth, events, fests, passes, ...)
│   ├── tests/            pytest suite (in-memory SQLite)
│   ├── .env.example      every setting the API reads
│   └── requirements*.txt
├── frontend/                HiveOut website: Next.js + Tailwind + TypeScript
│   ├── public/           logo, icons
│   └── src/
│       ├── app/          pages: home, fests, events, fest and event detail, sign in, My passes, profile,
│       │                 committee dashboard, admin
│       ├── components/   UI pieces (cards, panels) plus committee/ and admin/ screens
│       └── lib/          API client, auth, formatting, share-card images
├── docs/                 user flow, organiser guide and brand material
└── render.yaml           Render Blueprint for both services
```

## Run locally

Easiest: from the project folder run `./dev.sh`. It starts the API (http://localhost:8000) and the website (http://localhost:3000) together, and Ctrl+C stops both. `./dev.sh api` or `./dev.sh web` starts just one. It uses the Node in `.tools/` if present, otherwise the Node on your PATH, and the Python in `backend/venv`.

In Claude Code, `.claude/launch.json` defines the two servers (`hiveout-api` and `hiveout-web`), so the built-in browser can start them for you.

Or by hand:

Backend (Python 3.9+; use a Python from uv, Homebrew or python.org, not the one built into macOS, because Claude's preview pane cannot read the project through that one):

```bash
cd backend
python3.12 -m venv venv
./venv/bin/pip install -r requirements-dev.txt
cp .env.example .env      # then set SECRET_KEY (see the comment in the file)
./venv/bin/uvicorn app.main:app --reload --port 8000
```

Website (Node 20+):

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev               # http://localhost:3000
```

Tests: `cd backend && ./venv/bin/python -m pytest`

## Database changes

The schema is managed with Alembic (`backend/migrations`). The API upgrades the database to the latest version on startup, and an older database with no version table is adopted automatically. To change the schema, edit `models.py` and run `./venv/bin/alembic revision --autogenerate -m "what changed"` from `backend/`, then check the generated file. `DATABASE_URL` may be SQLite (local) or Postgres (`postgres://` URLs from hosts are accepted).

## Settings that matter

- `SECRET_KEY` is required (32+ characters). The API refuses to start without it.
- `ALLOWED_ORIGINS` lists the frontend URLs allowed to call the API.
- No default accounts exist. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters) to create the first admin on startup.
- `ORGANIZER_<FEST>_EMAIL` / `_PASSWORD` optionally create an owner for each seeded fest.
- `BREVO_API_KEY` and `MAIL_FROM_EMAIL` turn on email. Without them every notification still appears under the bell, and mail is printed in the server log.
- `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` (with `CASHFREE_ENV`) turn on online payments and refunds.
- `GOOGLE_CLIENT_ID` turns on Google sign-in.
- `REMINDERS=off` stops the day-before event reminders.

Admins can see which of these are working, and pause sign-ups, fest submissions or payments, under Admin > Settings and health.

## Known limitations

- Without Cashfree keys, paid registrations are confirmed without taking payment. Set the keys before charging anyone.
- The gate page (`/gate?fest=<slug>`) works without internet only on an https address (or localhost) and in the built site (`npm run build && npm start`), not in `npm run dev`. Download the pass list on each phone beforehand. Two phones that are both offline cannot know about each other: the clash is reported when they send their entries.
- An event must start and end on the same day's clock (an end time after midnight is refused); use a multi-day event instead.
- Organiser access is given by an admin; colleges cannot sign themselves up yet.
- SQLite on Render needs a paid disk; use Postgres for real data.
