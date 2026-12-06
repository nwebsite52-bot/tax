# Publish Tax Quest Academy — shortest safe path

## What is already prepared
- Node.js + Express application
- Student login, learning missions, quizzes and XP
- Admin panel and admin APIs
- SQLite database and session storage
- Dockerfile for Railway
- `/api/health` endpoint for deployment health checks

## What still requires the owner's account authorization
This project has not been published to a public URL. Publishing requires signing in to a GitHub account and a Railway account and authorizing the GitHub connection. The assistant cannot create or access those personal accounts from this session. Do not send account passwords, one-time codes, API tokens, or payment details in chat.

## Publish using GitHub + Railway
1. Create a **private** GitHub repository named `tax-quest-academy`.
2. Upload the **contents** of this ZIP to the repository root. `package.json`, `server.js`, `db.js`, `Dockerfile` and `public/` must be at the root (not inside an extra nested folder).
3. In Railway, create a project and choose **Deploy from GitHub Repo**. Authorize GitHub and select `tax-quest-academy`. Railway detects the root `Dockerfile`.
4. Add these Railway service variables before the first production deployment:
   - `NODE_ENV=production`
   - `PORT=3000`
   - `DB_PATH=/app/data/taxquest.sqlite`
   - `TRUST_PROXY=1`
   - `RAILWAY_RUN_UID=0`
   - `SESSION_SECRET=` a new random value of at least 32 characters
   - `ADMIN_USERNAME=admin`
   - `ADMIN_PASSWORD=` a unique strong password (not `admin123`)
5. Attach a persistent volume to the service at `/app/data`. This is required for saved student accounts, sessions, courses and progress.
6. Set the service healthcheck path to `/api/health`.
7. In Settings / Networking, generate a public domain. Student site: `https://YOUR-DOMAIN/`; admin panel: `https://YOUR-DOMAIN/admin`.
8. Test student registration, a lesson, a quiz, admin login and saved progress before sharing the link.

## Credentials and safety
- Local development default: username `admin`, password `admin123`. The first local admin login forces a password change.
- Production: use the strong `ADMIN_PASSWORD` set in Railway before the first database is created. On first admin login, set a unique new password when prompted.
- Never commit `.env`, database files, or secrets. The `.gitignore` already excludes these.

## Current Railway price note
Railway's Free plan currently includes $1/month in usage and services sleep when idle; the trial may include a one-time $5 credit. The Hobby plan is $5/month minimum and includes $5 in usage credits. Check Railway's official pricing before launch: https://railway.com/pricing
