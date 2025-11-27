Graph Studio Backend
====================

Quick start
- Copy `.env` from `.env` example and fill:
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
  - `OPENROUTER_API_KEY`
  - Google OAuth (no hardcoded URLs; all from .env):
    - `GOOGLE_CLIENT_ID`
    - `GOOGLE_CLIENT_SECRET`
    - `GOOGLE_REDIRECT_URI` (e.g. `http://localhost:8000/api/google/auth/callback`)
    - `FRONTEND_BASE_URL` (e.g. `http://localhost:3020`)
- Start the API:
  - `cd graph-studio/backend`
  - `./start.sh`

Supabase setup
- Use the schema in `graph-studio/backend/supabase_schema.sql`; it is a trimmed-down dataset for Graph Studio and differs from the repo root `supabase_schema.sql`.
- Run the file in the Supabase SQL editor (or `psql`) to create tables, triggers, and RLS policies. The script enables the `pgcrypto` extension automatically.
- The backend requires the service role key for the admin signup route; without it, `/api/auth/sign-up` returns `500`.
- Suggested indexes (add after running the script):
  - `CREATE INDEX IF NOT EXISTS idx_graphs_user_id ON public.graphs(user_id);`
  - `CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);`
  - `CREATE INDEX IF NOT EXISTS idx_sessions_graph_id ON public.sessions(graph_id);`
- Frontend expects signup conflicts to return HTTP `409`. Supabase errors such as `email_exists` are now translated automatically.

Common error: ModuleNotFoundError: No module named 'app'
- Cause: Running Uvicorn from the repo root so Python cannot find `graph-studio/backend/app`.
- Fix options:
  - Run from backend directory: `cd graph-studio/backend && uvicorn app.main:app --reload`.
  - Or set app dir: `uvicorn app.main:app --reload --app-dir graph-studio/backend`.
  - Or export `PYTHONPATH`: `PYTHONPATH=graph-studio/backend uvicorn app.main:app --reload`.

Health check
- GET `http://localhost:8000/health` → `{ "status": "ok" }`

Google OAuth: 403 access_denied (verification/testing)
- Symptom: "Access blocked: app has not completed the Google verification process".
- Cause: The app requests sensitive scopes (e.g. `spreadsheets.readonly`). In Testing mode, only Test users can authorize.
- Fix:
  1) In Google Cloud Console → APIs & Services → OAuth consent screen:
     - User type: `External`.
     - Publishing status: `Testing`.
     - Add your Gmail(s) under "Test users" (e.g. `hritvik2920@gmail.com`). Save.
  2) Wait 5–10 minutes for changes to propagate.
  3) Retry in an incognito window.
- Optional: minimize scopes to reduce verification friction. Backend uses only `https://www.googleapis.com/auth/spreadsheets.readonly`.
- Production: To allow any user without adding test users, complete Google App Verification for the scopes you need.

