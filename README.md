# Tax Quest Academy

A game-style taxation learning platform with a student website and a protected admin control room.

## What is included

- Student registration and login
- Server-side sessions and hashed passwords
- Five starter learning worlds, with lessons and practice quizzes
- Quiz scoring, pass threshold, XP awards and saved progress
- Student dashboard with level, XP, completed missions and quiz statistics
- Illustrative flat-rate calculator (not an official tax calculator)
- Admin dashboard with platform statistics
- Admin management for courses, lessons and quiz questions (create, edit, publish/unpublish and delete)
- Health endpoint for deployment checks (`/api/health`)
- Student listing with XP, lesson completions and quiz attempts
- SQLite database with foreign keys and persistent session storage
- Docker support for a server with a persistent data volume

## Local setup (Windows, macOS or Linux)

1. Install Node.js 20 or newer.
2. Extract the ZIP file to a folder.
3. Copy `.env.example` to a new file named `.env`.
4. Open a terminal in this folder and run:

   ```bash
   npm install
   npm start
   ```

5. Open `http://localhost:3000` for the student website.
6. Open `http://localhost:3000/admin` for the admin control room.
7. Open `http://localhost:3000/api/health` to check that the server responds.

### Initial admin login

- Username: `admin`
- Password: `admin123`

The first admin sign-in is forced to a password-change screen. Choose a unique password of at least 10 characters before the admin dashboard opens. The old password will no longer work after the change.

## Before publishing on the public internet

**Do not deploy with the default password or the example session secret.** The default credentials are only for the first local setup, as requested for this project.

1. Copy `.env.example` to `.env` and set a long, random `SESSION_SECRET` (at least 32 random characters).
2. Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` to a strong initial admin account before the first production start. If the database already contains an admin user, the existing database credentials remain in effect; environment variables do not reset an existing password.
3. Use HTTPS. Set `NODE_ENV=production` and, if the app is behind a trusted reverse proxy, set `TRUST_PROXY=1`.
4. Attach a persistent disk/volume and keep `DB_PATH` inside that volume. The SQLite database and session database must survive restarts and deployments.
5. Back up the `data/` directory regularly and restrict access to backups.

This application is a Node.js server app with a database. **A static-only drag-and-drop host such as a basic Netlify Drop deployment will not run the login, admin API or database.** Use a Node.js host or a VPS that supports a persistent disk/volume. Docker is included to make deployment easier.

## Docker

Build and run locally:

```bash
docker build -t tax-quest-academy .
docker run --name tax-quest -p 3000:3000 \
  -e NODE_ENV=production \
  -e PORT=3000 \
  -e SESSION_SECRET="replace-with-a-long-random-secret" \
  -e ADMIN_USERNAME="admin" \
  -e ADMIN_PASSWORD="set-a-strong-initial-password" \
  -v taxquest-data:/app/data \
  tax-quest-academy
```

For production, use a strong unique admin password and keep the named volume. Do not put real secrets in a public repository or share screenshots of them.

## Data and backup

The default database is `./data/taxquest.sqlite`. Session data is stored in `./data/sessions.sqlite`. Back up both while the app is stopped, or use a SQLite-aware backup process. Deleting the database resets users, courses, progress and the initial admin account.

## Important tax-content notice

Tax law and tax rates change. The included lessons are introductory educational material. The percentage calculator uses an assumed rate entered by the learner; it is not a current Pakistan tax slab calculator and must not be used to file a return or advise a client. Before publishing tax rates, exemptions, deadlines or filing steps, verify them against official sources for the relevant tax year and obtain professional review.

## Main project structure

```text
server.js              Express API, sessions, login and authorization
 db.js                 SQLite schema and starter-course seed data
 public/index.html     Student website
 public/app.js         Student learning/game interactions
 public/admin.html     Admin login and dashboard shell
 public/admin.js       Admin course, lesson, quiz and student management
 public/styles.css     Student website styling
 public/admin.css      Admin styling
 data/                 Created automatically; persistent app database
 .env.example          Local configuration template
 Dockerfile            Container build file
```
