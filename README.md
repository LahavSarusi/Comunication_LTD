# Communication_LTD - Secure Web System (Part A)

Web information system for **Communication_LTD**, a fictional company that markets internet
packages. Part A focuses on **secure development**: user registration, login and the
change-password and forgot-password screens are implemented.

| Layer    | Technology                                                       |
| -------- | ---------------------------------------------------------------- |
| Client   | ReactJS (JavaScript) + Vite, Axios, Zod                          |
| Server   | Node.js, Express 5, Sequelize ORM, Zod, Helmet, express-rate-limit |
| Database | SQLite (local file, `sqlite3` driver)                            |
| Language | JavaScript end to end                                            |

---

## Folder structure

```
Comunication_LTD/
├── package.json            # root: only "concurrently" + scripts to run both parts
├── .gitignore              # node_modules, .env, SQLite files, build output
├── README.md
├── backend/                # Express API (CommonJS) - its own package.json & node_modules
│   ├── index.js            # entry point: validate config, connect DB, start server
│   ├── .env.example        # committed template; HMAC_SECRET and SMTP_PASS are blank
│   ├── .env                # each developer's local copy; not committed
│   ├── config/
│   │   └── password-policy.json      # administrator-editable password policy
│   ├── data/               # database.sqlite (created at runtime, git-ignored)
│   └── src/
│       ├── app.js                    # Express app: helmet, CORS, JSON limit, routes, errors
│       ├── config/env.js             # loads + validates .env (fail fast)
│       ├── config/passwordPolicy.js  # loads + validates password-policy.json (fail fast)
│       ├── config/database.js        # Sequelize / SQLite connection
│       ├── models/                   # User, PasswordHistory, PasswordReset, associations
│       ├── validation/userSchemas.js # Zod registration schema built from the policy
│       ├── validation/loginSchemas.js # Zod login schema
│       ├── utils/crypto.js           # salt, HMAC-SHA256, timing-safe verify
│       ├── middleware/               # validate (Zod), errorHandler
│       ├── routes/auth.routes.js     # /api/auth/password-policy, /register, /change-password
│       ├── routes/login.routes.js    # /api/auth/login
│       ├── routes/passwordReset.routes.js # /forgot-password, /verify-reset-code, /reset-password
│       └── services/accountLockout.js # lockout shared by login and change password
│   └── test/                         # automated API tests (node --test)
└── frontend/               # React app (ES modules) - its own package.json & node_modules
    ├── .env.example        # optional API URL override
    ├── vite.config.js      # fixed port 5173 (must match backend CORS_ORIGIN)
    └── src/
        ├── App.jsx
        ├── api/client.js                    # Axios instance + error mapping
        ├── validation/registerSchema.js     # client-side Zod rules (built from the server policy)
        ├── validation/loginSchema.js        # client-side login checks
        ├── validation/changePasswordSchema.js
        ├── components/Register/             # Register.jsx + Register.css
        ├── components/Login/                # Login.jsx (reuses Register.css)
        ├── components/ChangePassword/       # ChangePassword.jsx (reuses Register.css)
        └── components/ForgotPassword/       # ForgotPassword.jsx (reuses Register.css)
```

Backend and frontend are fully separate npm projects (no npm workspaces), so their
dependencies never conflict. The root `package.json` only orchestrates them.

---

## Setup

Prerequisites: **Node.js 22.13 or newer** and **npm 11 or newer**. npm is included
with Node.js. Install Git to clone the repository and push changes; VS Code is
optional. Open a terminal in the project root, beside `backend` and `frontend`.

Install dependencies for the root, backend and frontend:

```powershell
npm run install:all
```

In Windows PowerShell, use `npm.cmd` instead of `npm` if `npm.ps1` is blocked.
Reopen the terminal after installing Node.js or Git.

**Create your local `backend/.env` once from the committed template.**
The repository contains `backend/.env.example` with the non-secret server,
database and project Gmail settings already filled in. From the project root,
run the following only if `backend/.env` does not already exist:

```powershell
Copy-Item backend/.env.example backend/.env
```

On macOS/Linux, use `cp backend/.env.example backend/.env` instead. Alternatively,
copy the file in your file manager and name the copy exactly `.env`, not `.env.txt`.
Keep `.env.example` unchanged as the shared template. If you already have a local
`.env`, keep it rather than overwriting your settings or existing HMAC key.
The backend reads `backend/.env` automatically when starting.

**Edit only your local `.env` to complete the two blank values below.**

**HMAC_SECRET — do these steps once:**

1. Run the following command **in the terminal**. It prints a new random key:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. Copy only the printed result (the 64-character key). Open `backend/.env`, find
   the existing line `HMAC_SECRET=`, and paste the key immediately after `=`.
   Do not paste the terminal command itself into `.env` and do not create a
   second `HMAC_SECRET` line.
3. Save `backend/.env`. **No JavaScript source file needs to be edited.** Keep
   this key for later runs; do not generate a new key every time you start.

**SMTP_PASS:** in the same `backend/.env`, find the existing line `SMTP_PASS=`
and paste the current Gmail App Password immediately after `=`. Obtain it
privately from the teammate managing the sender account, enter it without spaces,
and save the file. Use the App Password, not the normal Google account password.

Generate the HMAC key **once per local database**, not on every run. Keep it
unchanged for existing users. Developers with separate local databases may use
separate keys; a shared database requires the same key. The password-hashing
mechanism is explained under Security highlights below.

Everyone sends through **`comunication.ltd.pr@gmail.com`**, using the same current
App Password. No additional Gmail account is needed. Registration, login and
normal password change can run with `SMTP_PASS` empty; email recovery needs it.

Commit only `backend/.env.example`, with **`HMAC_SECRET` and `SMTP_PASS` empty**.
Keep the filled-in `backend/.env` local; the existing `.gitignore` excludes it.
Use Git commits and `git push` for source changes.

If `.env` was previously tracked, an ignore rule alone does not remove it from
Git. Stop tracking it once with `git rm --cached backend/.env`; this keeps the
local file on your computer. Revoke and replace any secrets previously committed.

> **Database driver:** the project uses **SQLite through the `sqlite3` package** - not MySQL.
> If you ever recreate the backend from scratch: `npm uninstall mysql2` then `npm install sqlite3`
> inside `backend/`.
>
> `sqlite3` is a native module: its install script downloads a prebuilt binary for your OS.
> npm 11 only runs install scripts that are approved, so `backend/package.json` approves exactly
> this one version (`"allowScripts": { "sqlite3@6.0.1": true }`). After upgrading `sqlite3`, run
> `npm install-scripts approve sqlite3` inside `backend/` again. The warning
> `prebuild-install@7.1.3: No longer maintained` during install comes from `sqlite3` itself and is
> harmless.
>
> `backend/package.json` also contains an `overrides` entry that makes Sequelize use `uuid` 11.1.1
> instead of 8.3.2, fixing advisory GHSA-w5hq-g745-h8pq so `npm audit` reports 0 vulnerabilities.

## Run

Complete Setup above, then run the command below whenever you work on the
project. Restart the server after editing `backend/.env`.

| Part             | URL                                   |
| ---------------- | ------------------------------------- |
| Frontend (React) | <http://localhost:5173>  ← open this  |
| Backend (API)    | <http://127.0.0.1:4000>               |

Open exactly `http://localhost:5173` - `http://127.0.0.1:5173` is a *different origin* and the
CORS allowlist will block it.

### Option A - backend and frontend together (one terminal)

From the project root:

```powershell
npm run dev
```

Both parts start in the same terminal; output lines are prefixed `[api]` (backend) and `[web]`
(frontend). Press `Ctrl+C` once to stop both.

### Option B - backend and frontend separately (two terminals)

Start the **backend first** - the React form loads the password policy from the API, and without
it the page shows "Cannot reach the server" (click **Try again** once the backend is up).

**Terminal 1 - backend**

```powershell
npm run dev:backend          # from the project root
# or
cd backend
npm run dev                  # auto-restarts on file changes (nodemon)
npm start                    # alternative: plain node, no auto-restart
```

Ready when you see: `Communication_LTD API listening on http://127.0.0.1:4000`

**Terminal 2 - frontend**

```powershell
npm run dev:frontend         # from the project root
# or
cd frontend
npm run dev
```

Ready when you see: `Local: http://localhost:5173/` - then open that address in the browser.

Press `Ctrl+C` in each terminal to stop that part.

### Production build of the frontend (optional)

```powershell
cd frontend
npm run build                # creates frontend\dist
npm run preview              # serves the built files to check them locally
```

Note: `npm run preview` uses port 4173, which is not in the CORS allowlist. To use the API
from the preview, temporarily set `CORS_ORIGIN=http://localhost:4173` in `backend\.env` and
restart the backend.

---

## Password policy (configuration file)

The policy lives in [backend/config/password-policy.json](backend/config/password-policy.json)
and is managed by the system administrator.

| Setting            | Value | Meaning                                                        |
| ------------------ | ----- | -------------------------------------------------------------- |
| `minLength`        | 10    | Minimum password length                                        |
| `maxLength`        | 128   | Maximum length (prevents abuse with huge inputs)               |
| `complexity`       | all `true` | Require uppercase, lowercase, digits, special characters  |
| `historyCount`     | 3     | Previous passwords that may not be reused when changing password |
| `dictionary`       | list  | Password may not contain any of these words (case-insensitive) |
| `maxLoginAttempts` | 3     | Consecutive wrong passwords (login or change password) before the account is locked |
| `lockoutMinutes`   | 15    | How long the account stays locked after that                   |

- The file is validated at startup. A wrong type or unsafe value (e.g. `minLength` below 8)
  makes the server **refuse to start** with a clear message.
- Changes apply after a restart (in development `nodemon` restarts automatically).
- The React form downloads the public part of the policy (`GET /api/auth/password-policy`), so
  the browser checklist always matches the server. The dictionary and the login-attempt and
  lockout settings are **not** sent to the browser.
- `maxLoginAttempts` and `lockoutMinutes` are enforced by login **and** change password, with one
  shared per-account counter (`failed_login_attempts` / `locked_until` columns). `historyCount` is loaded and the `password_history` table is ready
  for it; it is enforced by change-password.

---

## API

### `GET /api/auth/password-policy`
`200` → `{ "minLength": 10, "maxLength": 128, "complexity": { ... } }`

### `POST /api/auth/register`
Body (JSON, max 10 KB): `{ "username": "...", "email": "...", "password": "..." }`

| Status | When                                                                      |
| ------ | ------------------------------------------------------------------------- |
| 201    | Created → `{ message, user: { id, username, email } }` (no salt / hash)   |
| 400    | Validation failed → `{ error, formErrors, fieldErrors }`, or malformed JSON |
| 409    | Username or email already in use (one combined message)                   |
| 429    | More than 10 registration attempts from the same IP within 15 minutes     |
| 500    | Unexpected error → generic message only                                   |

### `POST /api/auth/change-password`
Body (JSON, max 10 KB): `{ "username": "...", "currentPassword": "...", "newPassword": "..." }`

| Status | When                                                                      |
| ------ | ------------------------------------------------------------------------- |
| 200    | Changed → `{ message }`                                                   |
| 400    | Validation failed, or the new password equals the current one or one of the last `historyCount` passwords → `{ error, formErrors, fieldErrors }` |
| 401    | Unknown username or wrong current password (one identical message)        |
| 423    | Account locked after `maxLoginAttempts` wrong passwords (login and change password count together); `Retry-After` header set |
| 429    | More than 10 change attempts from the same IP within 15 minutes           |
| 500    | Unexpected error → generic message only                                   |

### `POST /api/auth/login`
Body (JSON, max 10 KB): `{ "username": "...", "password": "..." }`

| Status | When                                                                      |
| ------ | ------------------------------------------------------------------------- |
| 200    | Logged in → `{ message, user: { id, username, email } }` (no salt / hash) |
| 400    | Validation failed (missing field, non-string, bad username format, extra key) |
| 401    | Unknown username **or** wrong password (one message: `Invalid username or password`) |
| 423    | Account locked after `maxLoginAttempts` wrong passwords (login and change password count together); `Retry-After` header set |
| 429    | More than 10 failed logins from the same IP within 15 minutes             |
| 500    | Unexpected error → generic message only                                   |

### Database tables

- **users** - `id` (UUID), `username` (unique), `email` (unique), `salt`, `password_hash`,
  `failed_login_attempts`, `locked_until`, `created_at`, `updated_at`
- **password_history** - `id` (UUID), `user_id` → users (ON DELETE CASCADE), `salt`,
  `password_hash`, `created_at`

---

## Security highlights

### 1. Password storage: HMAC-SHA256 + unique salt
[backend/src/utils/crypto.js](backend/src/utils/crypto.js)
```
salt         = crypto.randomBytes(16)                         → 32 hex chars, new for every user
passwordHash = HMAC-SHA256(key = HMAC_SECRET, msg = salt + password)  → 64 hex chars
```
- **Only `salt` and `passwordHash` are stored** - the plaintext password is never saved or logged.
- **Salt** (from Node's cryptographically secure random generator): two users with the same
  password get different hashes, and precomputed rainbow tables are useless.
- **HMAC with a secret key** (the key acts as a *pepper*): the key lives in `.env`, not in the
  database. An attacker who steals only the database file cannot even start guessing passwords
  without the key.
- **Timing-safe verification** (`crypto.timingSafeEqual`) is used wherever a password is
  checked, so response time does not reveal how much of a hash matched.
- Registration writes the user and the first `password_history` row in **one transaction**
  (both or nothing).

### 2. Secret management
- `HMAC_SECRET` is loaded from `backend/.env` with **dotenv** - never hardcoded.
- `backend/.env.example` is the committed template, with blank `HMAC_SECRET`
  and `SMTP_PASS` values. Each developer copies it to a local `backend/.env`.
- The filled-in `.env` is excluded by `.gitignore` and must not be committed.
  If it was already tracked, remove it from Git tracking explicitly.
- The environment is validated at startup: if `HMAC_SECRET` is missing or shorter than
  32 characters, the server **refuses to start**.
- Frontend `VITE_*` variables end up in browser code, so only the public API URL is placed there.

### 3. SQL injection prevention
- User input is never concatenated into SQL text, so input such as `' OR 1=1--` is treated as
  plain data. Registration writes through the **Sequelize ORM**, which sends `INSERT` values as
  **bound parameters** (`$1, $2 ...`). Note that Sequelize's `SELECT` finders (`findOne`) do not
  bind: they *escape* the value into the SQL text (`'x'' OR 1=1--'`). That is safe, but it is
  escaping, not parameters, so login and change password use **explicit parameterized queries**
  instead (see 10 and 11).
- **Allowlist validation** comes first: usernames may only contain `a-z 0-9 _`, so such payloads
  are rejected with `400` before reaching the database.
- The approach is **validate + parameterize**, not "strip dangerous characters" - stripping is
  fragile and silently changes user data.

### 4. Type confusion ("NoSQL-style" operator injection) and mass assignment
- NoSQL injection itself does not apply to SQLite, but the same trick - sending an object
  instead of a string, e.g. `{"username": {"$gt": ""}}` - is blocked: every field must be a
  **string** or the request is rejected.
- The schema is a **strict object**: unknown keys (`salt`, `passwordHash`, `isAdmin`, ...) are
  rejected, and the handler writes only explicitly listed fields. A client can never set its own
  salt, hash or privileges.

### 5. Input validation and normalization (Zod)
[backend/src/validation/userSchemas.js](backend/src/validation/userSchemas.js)
- Username and email are trimmed and lowercased, so `Admin` and `admin` cannot both register
  (SQLite `UNIQUE` is case-sensitive otherwise).
- Email format and length (max 254) are checked; the password is **never** trimmed or changed.
- Password rules come from the policy file: length, the four character classes, dictionary
  words, and "must not contain the username".
- Validation errors never echo the submitted values, so a password is never reflected back.

### 6. CORS
[backend/src/app.js](backend/src/app.js)
- An **allowlist with exactly one origin** (`CORS_ORIGIN`, the React dev server) - never `*`.
- Only `GET` / `POST` and the `Content-Type` header are allowed; no credentials.
- A request from any other website receives no `Access-Control-Allow-Origin` header, so the
  browser blocks it. Vite runs with `strictPort` so the origin cannot silently change.

### 7. HTTP hardening
- **Helmet** sets security headers (Content-Security-Policy, `X-Content-Type-Options: nosniff`,
  frame protection, HSTS) and removes `X-Powered-By`.
- **Rate limiting** on registration: 10 attempts / 15 minutes per IP → `429`. On login: 10
  *failed* attempts / 15 minutes per IP (successful logins are not counted).
- **Body size limit** of 10 KB and JSON-only bodies.
- The API listens on `127.0.0.1` by default, so it is not reachable from other computers.

### 8. Error handling and data minimization
- A central error handler returns short generic messages - **no stack traces, SQL or internals**.
  Details are logged on the server only. SQL logging is turned off.
- A taken username or email gives a **single combined message**, so the response does not say
  which one exists.
- The User model **hides `salt`, `passwordHash` and lockout fields by default** (default scope +
  `toJSON`); the API returns only `id`, `username`, `email`.
- Primary keys are **random UUIDs**, so user IDs cannot be guessed (1, 2, 3...).

### 9. Client-side security (React)
- React escapes all rendered text; `dangerouslySetInnerHTML` is never used → **XSS prevention**.
- Client validation (same rules, built from the server policy) improves usability only - **the
  server re-validates everything** and is the real security boundary.
- The password is **not hashed in the browser** (a client-side hash would simply become the new
  password); it is sent to the server, which hashes it.
- `autoComplete="new-password"`, confirm-password field, live policy checklist, password removed
  from memory after success, and separate messages for network, 400, 409, 429 and 500 errors.

### 10. Login: account lockout and no user enumeration
[backend/src/routes/login.routes.js](backend/src/routes/login.routes.js),
[backend/src/services/accountLockout.js](backend/src/services/accountLockout.js)
- **Verification:** the server recomputes `HMAC-SHA256(salt + password)` with the user's stored
  salt and compares it to the stored hash with `crypto.timingSafeEqual`. The password itself is
  never stored, logged or compared in plain text.
- **SQL injection - Parameters:** every login query is a fixed SQL text with named placeholders,
  and the values travel separately as **bound parameters** (prepared statement):
  ```js
  sequelize.query('SELECT ... FROM users WHERE username = $username LIMIT 1',
                  { bind: { username }, type: QueryTypes.SELECT })
  ```
  SQLite receives the SQL text and the value apart, so the input can never change the query:
  sent as a parameter, `x' OR 1=1--` is simply a username that does not exist (0 rows). The
  `UPDATE` statements for the lockout counter are parameterized the same way.
- **Allowlist first:** the username also passes the same `a-z 0-9 _` allowlist as registration,
  so `' OR 1=1--` is rejected with `400` before any query runs. Type-confusion payloads
  (`{"$gt": ""}`) and extra keys are rejected too. A password is never part of any SQL: it is
  only fed into the HMAC.
- **Account lockout (from the policy file):** the lockout lives in `services/accountLockout.js` and
  is shared with change password (see 11), on the same per-account counter. Before the password is checked, one atomic conditional
  `UPDATE ... WHERE <not locked> ... RETURNING failed_login_attempts` reserves the attempt, so parallel requests cannot slip
  extra guesses past the limit: SQLite runs the statements one at a time, so 100 requests sent
  at once get the numbers 1 to 100, and only numbers up to `maxLoginAttempts` (3) are allowed to
  check the password. A locked account matches no row, and any number above the limit is refused,
  both with `423` and without checking the password, so even a correct guess gives the attacker no
  signal. When the last allowed attempt fails, `locked_until` is set `lockoutMinutes` (15) ahead.
  A correct password within the limit resets the counter; the same `UPDATE` clears an expired
  lock and starts a fresh count. Tested by sending 6 wrong passwords and the correct one in
  parallel: only 3 passwords are checked and the correct one is refused with `423`.
- **No user enumeration:** the server checks whether the user exists (requirement 3c), but an
  unknown username and a wrong password get the **same `401` message**, so the answer does not
  tell an attacker which usernames are registered (OWASP recommendation). For an unknown username
  the server still runs one HMAC comparison against a dummy hash, so the response time does not
  reveal whether the account exists either.
- **Per-IP rate limit** on failed logins (see 7) adds a second layer against password spraying
  across many accounts.
- **Data minimization:** the success response lists only `id`, `username`, `email`. The salt,
  hash and lockout fields are read only inside the server and never sent.
- **Client:** `autoComplete="current-password"`, the password field is cleared after every
  attempt (success or failure), and server text is rendered as escaped JSX text.

### 11. Change password
[backend/src/routes/auth.routes.js](backend/src/routes/auth.routes.js)
- The same pipeline as registration: strict Zod schema (strings only, no unknown keys) and
  the username allowlist. Every query of this route is an **explicit parameterized query**
  (`sequelize.query` with `bind`): the user lookup and lockout counter (shared with login), the
  `password_history` lookup, and the `UPDATE` of the new password. `' OR 1=1--` as a username
  is rejected with `400`; as a password it is just a wrong password (`401`).
- **The current password is required** and verified with the stored salt and
  `crypto.timingSafeEqual`. Knowing a username is not enough to change its password.
- **No user enumeration**: an unknown username and a wrong password return the same `401`
  message, and the unknown-username path still performs one HMAC comparison so its response
  time is similar.
- **Account lockout, the same as login (see 10):** a wrong current password is a password
  guess, so it goes through the same code and the **same per-account counter**. The attempt is
  reserved atomically before the password is checked; after `maxLoginAttempts` (3) wrong
  passwords, on login and change password together, the account is locked for `lockoutMinutes`
  (15) and both routes answer `423` with `Retry-After` without checking the password, even a
  correct one. Parallel requests cannot get extra guesses. A correct current password resets
  the counter: on success the reset is in the same transaction as the password update, and it
  also happens when only the new password is rejected (history), so a user who picks an old
  password is not locked out.
- **Password history**: the new password is compared (each with its own salt) against the
  current password and the last `historyCount` rows of `password_history`. A match returns `400`.
- The new password gets the **full policy** (length, complexity, dictionary, must not contain
  the username) and a **new random salt**.
- The `users` update (new salt and hash, lockout counter reset) and the new `password_history`
  row are written in **one transaction**.
- **Rate limited** per IP as well (10 attempts / 15 minutes), against guessing across many
  accounts.
- **Stored XSS**: the only user text this feature could store is the username, which the
  allowlist limits to `a-z 0-9 _`; passwords are stored only as hashes. Responses never echo
  submitted values, and React renders all text escaped.
- In the browser, the password fields are cleared after success, the current password is
  cleared after a `401` or `423`, and switching screens unmounts the form.

---

### 12. Forgot password (Part A, section 5)

The recovery implementation is based on `feature/change-password` / PR #1 at
`444996e07ffb25f62a50eee020f2124b2a4dd56f`. It preserves that PR's normal
change-password screen and adds a separate recovery authorization flow.

- **UI:** Login → Forgot password → registered email → emailed code → new password
  and confirmation → return to Login. There is also a Forgot password tab.
- **Course-required SHA-1:** the emailed value is
  a six-digit decimal code derived from `SHA1(crypto.randomBytes(32))`
  by taking the digest modulo 1,000,000 and padding leading zeros to six digits.
  SHA-1 transforms the random bytes; the random generator supplies the entropy.
  Password storage continues to use the existing HMAC-SHA256 + per-password salt.
- **Database:** a new `password_resets` table is created by `sequelize.sync()`.
  No existing table needs alteration and no existing database needs deletion.
  Only SHA-256 digests of the email code and subsequent reset authorization are
  stored. One row per user means a new code replaces any previous recovery flow.
- **Expiry / replay:** codes expire after 10 minutes and allow at most 5 guesses.
  An atomic conditional update reserves each guess before comparison. A correct
  code is exchanged once for a separate 32-byte random authorization, valid for
  10 minutes and usable only on the recovery reset endpoint. Password update,
  history insertion and authorization consumption share one SQLite IMMEDIATE
  transaction, so simultaneous requests cannot reuse the authorization.
- **Policy / integration:** reset uses the same password policy, username rule,
  history semantics (current password plus last `historyCount` history rows),
  and hash utilities as registration and PR #1. It clears login lockout after
  successful recovery. Recovery is bound to the password hash at issuance, so
  changing a password through section 2 also invalidates outstanding recovery
  codes and authorizations, without changing the section 2 implementation.
- **Email:** Nodemailer SMTP with mandatory TLS and normal certificate verification.
  The committed `backend/.env.example` supplies `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_SECURE`, `SMTP_USER`, and `SMTP_FROM`. Copy it to a local `backend/.env`
  once and fill in the current `SMTP_PASS` there, as described above.
  Port 465 uses `SMTP_SECURE=true`; port 587 uses
  `SMTP_SECURE=false` and mandatory STARTTLS. See the
  [Nodemailer SMTP documentation](https://nodemailer.com/smtp).
  Missing settings return 503 for every address, while registration/login remain
  available. SMTP failures remove the undeliverable code and log only a fixed
  message, without credentials or code text. SMTP acceptance is not a guarantee
  of final delivery to the inbox; check the provider/spam folder if necessary.
- **Abuse / input:** 60 recovery requests per IP per 15 minutes, with a separate
  10-request email limit and a 60-second per-account resend cooldown. Inputs use
  strict Zod schemas, fixed SQL with bound values, or Sequelize writes.
- **Responses / browser:** email requests return the same message for known and
  unknown addresses, cooldowns and delivery failures. This hides those outcomes
  in the response body; synchronous SMTP still creates a timing difference.
  Responses use `Cache-Control: no-store`. React renders text with escaping;
  reset authorizations stay in component memory and never enter URLs or browser
  storage. HTTPS must be used when deployed beyond local development.

| Endpoint | Body | Success | Common errors |
| --- | --- | --- | --- |
| `POST /api/auth/forgot-password` | `{ email }` | 200, generic message | 400 validation, 429 rate limit, 503 missing SMTP |
| `POST /api/auth/verify-reset-code` | `{ email, code }` | 200, `{ message, resetToken }` | 400 invalid/expired/exhausted/consumed code, 429 |
| `POST /api/auth/reset-password` | `{ resetToken, password, confirmPassword }` | 200, success message | 400 invalid authorization, policy/history/confirmation failure, 429 |

`backend/test/password-reset.test.js` adds 16 integration tests. Together with PR #1,
`npm --prefix backend test` runs 50 tests. The automated tests use a temporary database, their own random secret and a
mock SMTP transport. They do not need your Gmail credentials, send real emails
or validate a real mailbox configuration.
For a manual email check, register a test user with an inbox you can access,
request a code through Forgot password, enter the six digits, reset the password
and verify that the new password works. The recipient address used to register
can differ from the project sender address.

## Known limitations and production notes

- **HMAC-SHA256 is a fast function.** It meets the course requirement, and the secret key adds
  strong protection, but production systems should use a deliberately slow password hash
  (**Argon2id**, scrypt or bcrypt), optionally combined with a pepper.
- **Changing `HMAC_SECRET` invalidates every stored password** - keep it safe and backed up.
- **HTTPS is mandatory in production** - the password travels in the request body.
- The rate limiter keeps its counters in memory (reset on restart, per server instance).
- **Login does not create a session yet.** It verifies the credentials and returns the user; a
  real system would now issue a session (an `HttpOnly`, `Secure`, `SameSite` cookie or a
  short-lived token) that later screens check.
- **The `423` lockout response reveals that the account exists** (only existing accounts can be
  locked). This is the usual trade-off for showing users why they cannot log in; the per-IP rate
  limit keeps it from being used to scan many usernames.
- Lockout can be used to lock out a known user on purpose (denial of service). The lock is
  temporary (`lockoutMinutes`) for that reason; production systems add CAPTCHA or e-mail unlock.
- `sequelize.sync()` creates missing tables only; production would use versioned migrations.
- Keep the project outside OneDrive-synced folders (e.g. `C:\dev\`): syncing can lock the SQLite
  file and slows down `node_modules`.

---

## Automated tests

```powershell
npm --prefix backend test
```

Runs the login and change-password API tests with Node's built-in test runner (no extra
packages). They use a temporary SQLite file and a random HMAC secret, so the real database and
`.env` secret are not touched. Covered: success, wrong password / unknown user (`401`), account
lockout (`423`, shared between login and change password, counter reset, lock expiry, parallel
requests), password history, weak and dictionary passwords, SQL injection, XSS and
operator-object payloads, unknown keys, malformed JSON, and the rate limit.

## Manual tests (PowerShell)

```powershell
$api = 'http://127.0.0.1:4000/api/auth/register'
function Register($body) {
  try { Invoke-RestMethod -Method Post -Uri $api -ContentType 'application/json' -Body $body }
  catch { $_.Exception.Response.StatusCode.value__; $_.ErrorDetails.Message }
}

Register '{"username":"dana_2","email":"dana@example.com","password":"Gr8t!Horizon#77"}'   # 201
Register '{"username":"DANA_2","email":"x@example.com","password":"Gr8t!Horizon#77"}'      # 409
Register "{`"username`":`"x' OR 1=1--`",`"email`":`"a@b.co`",`"password`":`"Gr8t!Horizon#77`"}"  # 400
Register '{"username":{"$gt":""},"email":"a@b.co","password":"Gr8t!Horizon#77"}'          # 400
Register '{"username":"eve","email":"e@b.co","password":"Gr8t!Horizon#77","salt":"00"}'   # 400
Register '{"username":"weak","email":"w@b.co","password":"MyPassword#2026"}'              # 400 (dictionary)
```

Login (run after the registration of `dana_2` above):

```powershell
$login = 'http://127.0.0.1:4000/api/auth/login'
function Login($body) {
  try { Invoke-RestMethod -Method Post -Uri $login -ContentType 'application/json' -Body $body }
  catch { $_.Exception.Response.StatusCode.value__; $_.ErrorDetails.Message }
}

Login '{"username":"DANA_2","password":"Gr8t!Horizon#77"}'          # 200 (username is case-insensitive)
Login '{"username":"nobody","password":"Gr8t!Horizon#77"}'          # 401 (same message as a wrong password)
Login "{`"username`":`"x' OR 1=1--`",`"password`":`"anything`"}"    # 400 (allowlist, no query runs)
Login '{"username":{"$gt":""},"password":"x"}'                      # 400 (must be a string)
Login '{"username":"dana_2","password":"Wrong!Pass#1"}'             # 401 (1st failure)
Login '{"username":"dana_2","password":"Wrong!Pass#2"}'             # 401 (2nd failure)
Login '{"username":"dana_2","password":"Wrong!Pass#3"}'             # 423 (3rd failure -> locked)
Login '{"username":"dana_2","password":"Gr8t!Horizon#77"}'          # 423 (locked, even with the right password)
```

Change password (uses its own user, `cp_demo`):

```powershell
$cp = 'http://127.0.0.1:4000/api/auth/change-password'
function ChangePw($body) {
  try { Invoke-RestMethod -Method Post -Uri $cp -ContentType 'application/json' -Body $body }
  catch { $_.Exception.Response.StatusCode.value__; $_.ErrorDetails.Message }
}

Register '{"username":"cp_demo","email":"cp@example.com","password":"Gr8t!Horizon#77"}'                       # 201
ChangePw '{"username":"cp_demo","currentPassword":"Gr8t!Horizon#77","newPassword":"Blue-Kettle_42x!"}'   # 200
ChangePw '{"username":"cp_demo","currentPassword":"Blue-Kettle_42x!","newPassword":"Gr8t!Horizon#77"}'   # 400 (used recently)
ChangePw '{"username":"cp_demo","currentPassword":"Wrong!Pass#1","newPassword":"Winter*Maple9Road"}'     # 401 (1st wrong password)
ChangePw '{"username":"cp_demo","currentPassword":"Wrong!Pass#2","newPassword":"Winter*Maple9Road"}'     # 401 (2nd)
ChangePw '{"username":"cp_demo","currentPassword":"Wrong!Pass#3","newPassword":"Winter*Maple9Road"}'     # 423 (3rd -> locked)
ChangePw '{"username":"cp_demo","currentPassword":"Blue-Kettle_42x!","newPassword":"Winter*Maple9Road"}' # 423 (locked, even with the right password)
Login '{"username":"cp_demo","password":"Blue-Kettle_42x!"}'                                             # 423 (the lock is shared with login)
```

## Troubleshooting

- **`node` is not recognized** - Node is installed but the terminal started before installation:
  close *all* VS Code windows and reopen.
- **Port 5173 / 4000 already in use** - stop the other process (Vite is set to fail instead of
  switching ports, because CORS only allows port 5173).
- **CORS error in the browser** - make sure you opened `http://localhost:5173` and that
  `CORS_ORIGIN` in `backend/.env` matches it.
- **"Invalid environment configuration"** - on first setup, copy
  `backend/.env.example` to `backend/.env` and fill in `HMAC_SECRET`. Check that
  `CORS_ORIGIN` is set too. Keep the existing key for an existing database.
- **"Password recovery email is not configured"** - fill in `SMTP_PASS` in the
  existing `backend/.env`, check that the other prefilled SMTP values are present,
  and restart the backend.
- **No reset email arrives** - check spam, confirm that the email was registered
  in this computer's database, and verify the current Gmail App Password. Wait at
  least a minute before requesting another code.
