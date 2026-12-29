# Premier Portal

A web portal for Premier Charter School that gives teachers and staff quick access to their subject-specific Google Drive folders. Users log in with their school credentials, see only the subjects assigned to them, and open the corresponding Drive folder in one click.

## Features

- **Authentication** — Google Sign-In, verified by the backend (no passwords stored)
- **Role-based access** — Enforced by the backend: teachers receive only their assigned subjects' Drive links; only admins can view or manage users
- **Subject Drive** — Each subject links directly to its Google Drive folder (links live in the database, not in the frontend code)
- **User management** — Admins can add, edit, and deactivate user accounts
- **Covers all grade levels** — Pre-K through 12th grade, including AP and elective courses

## Tech Stack

- **Frontend**: React (Create React App), hosted on Vercel
- **Backend**: Node.js + Express in [server/](server/), hosted on Google Cloud Run
- **Database**: PostgreSQL on Neon
- **Auth**: Google Sign-In (Google Identity Services), with sessions issued by the backend
- **Routing**: React Router v6
- **File storage**: Google Drive (linked via Drive folder URLs)

## Getting Started

### Prerequisites

- [Node.js 24+](https://nodejs.org/en/download) — includes `npm`
- [Git](https://git-scm.com/downloads)

### Installation

```bash
git clone <repo-url>
cd premier
npm install
```

### Running Locally

You need a Postgres database (a free Neon branch works) and a Google OAuth
client ID (see [Deployment](#deployment), steps 1–2).

```bash
# Backend (terminal 1)
cd server
npm install
cp .env.example .env          # fill in DATABASE_URL, GOOGLE_CLIENT_ID, JWT_SECRET
npm run db:setup -- --admin you@gmail.com
npm run dev                   # http://localhost:8080

# Frontend (terminal 2, repo root)
cp .env.example .env.local    # REACT_APP_API_URL=http://localhost:8080 + client ID
npm start                     # http://localhost:3000
```

### Building for Production

```bash
npm run build
```

Outputs an optimized build to the `build/` folder.

### Push to Github

```bash
git push
```

## Project Structure

```
src/                          # React frontend
├── api/client.js             # Calls the backend; stores the session token
├── components/
│   └── GoogleSignInButton.jsx
├── pages/
│   ├── LoginPage.jsx         # Google sign-in
│   ├── SubjectDrive.jsx      # Subject selector and Drive links (from /api/me)
│   └── UsersPage.jsx         # Admin user management
└── routes/
    ├── RequireAuth.jsx       # Loads /api/me, redirects if not allowed
    └── router.js
server/                       # Backend API (Cloud Run)
├── src/app.js                # Routes and permission checks
├── src/auth.js               # Google token verification, sessions
├── src/repo.js               # SQL queries
├── db/schema.sql             # Tables
├── db/subjects.json          # Subject names + Drive folder URLs
└── scripts/setup-db.js       # Creates tables, loads subjects, makes an admin
```

## How access control works

1. The browser gets a Google ID token from "Sign in with Google" and sends it
   to `POST /api/auth/google`.
2. The backend verifies the token with Google, finds (or creates) the user by
   email in Postgres, and returns a signed session token (valid 8 hours).
3. Every other request sends that token. The backend re-reads the user's role
   and subjects from the database on **every request**, so changes and
   deletions take effect immediately.
4. `GET /api/me` returns only the Drive links the user may open. `/api/users`
   endpoints answer `403` for anyone who isn't an admin.

A first-time Google user becomes a teacher with no subjects and sees nothing
until an admin assigns subjects. Admins can't demote or delete themselves.

To change a subject's Drive link, edit `server/db/subjects.json` and re-run
`npm run db:setup` (or update the `subjects` table directly).

## Deployment

### 1. Database (Neon)

1. Create a Neon project and copy its connection string (Dashboard → Connect).
2. From `server/`, create the tables and your admin account:

   ```bash
   DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require" \
     npm run db:setup -- --admin you@gmail.com
   ```

### 2. Google OAuth client

In [Google Cloud Console](https://console.cloud.google.com/) → APIs & Services:

1. **OAuth consent screen**: user type *External*, fill in the app name and
   support email. Then **publish** the app (*In production*). While it is in
   *Testing*, only listed test users can sign in. The default email/profile
   scopes don't require Google verification.
2. **Credentials → Create credentials → OAuth client ID → Web application.**
   Under *Authorized JavaScript origins*, add `http://localhost:3000` and your
   Vercel URL (e.g. `https://premier.vercel.app`). Copy the client ID.

### 3. Backend (Cloud Run)

From the repo root, with the [gcloud CLI](https://cloud.google.com/sdk/docs/install):

```bash
# One-time: store secrets in Secret Manager
printf '%s' "postgresql://...neon.tech/neondb?sslmode=require" | \
  gcloud secrets create premier-database-url --data-file=-
node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64'))" | \
  gcloud secrets create premier-jwt-secret --data-file=-

# Let Cloud Run's service account read them (find PROJECT_NUMBER with
# `gcloud projects describe $(gcloud config get-value project)`)
for s in premier-database-url premier-jwt-secret; do
  gcloud secrets add-iam-policy-binding $s \
    --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
    --role="roles/secretmanager.secretAccessor"
done

# Deploy (pick a region close to your Neon region)
gcloud run deploy premier-api --source server --region us-east1 \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_CLIENT_ID=YOUR_CLIENT_ID,FRONTEND_ORIGINS=https://premier.vercel.app" \
  --set-secrets "DATABASE_URL=premier-database-url:latest,JWT_SECRET=premier-jwt-secret:latest"
```

`--allow-unauthenticated` is required because browsers call the API directly.
The API does its own authentication on every route except `/healthz`.

`FRONTEND_ORIGINS` is a comma-separated list of exact origins. Vercel preview
deployments have their own URLs; add any you want to sign in from (here and in
the OAuth client's JavaScript origins).

### 4. Frontend (Vercel)

In Vercel → Project → Settings → Environment Variables, set:

- `REACT_APP_API_URL` = the Cloud Run service URL (no trailing slash)
- `REACT_APP_GOOGLE_CLIENT_ID` = the OAuth client ID

Then redeploy. CRA reads these at build time, so changing them always needs a
redeploy.
