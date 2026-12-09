# Spec changes in V0

What the V0 build adds to, changes in, or leaves out of the two spec documents:
`docs/kenpath-prd.pdf` (PRD v3) and `docs/kenpath-dev-docs.pdf` (Developer Documentation).
Anything not listed here is built as the spec says.

V0 status, 9 Dec 2026: complete and verified locally. It is not deployed to GCP yet: Sankalp decided to test locally first.

---

## 1. Farmer login: Aadhaar + OTP instead of Farmer ID + OTP

**Spec** (PRD §4, §5, §11; Dev doc B1, C9): the farmer logs in with an 11-digit Farmer ID (`27` + 9 digits). Sign-up shows the new ID with a copy button.

**V0:**

- The farmer logs in with their **12-digit Aadhaar number + OTP**. Farmers don't remember system IDs; they know their Aadhaar.
- The Aadhaar field:
  - Is shown grouped as `XXXX XXXX XXXX` while typing.
  - Is checked with the Verhoeff checksum that real Aadhaar numbers carry, so a typo is caught on screen.
  - Enables "ओटीपी पाठवा" only when the number is valid.
- After "Send OTP" the button shows the mobile with only the last 2 digits: `OTP पाठवला: XXXXXXXX01`.
- **One Aadhaar = one account.** A second sign-up with the same Aadhaar gets 409 `auth.aadhaarTaken`.
- The duplicate-benefit check (`apply.duplicate`, `apply.priorBenefit`) is unchanged and per account. One Aadhaar per account means a farmer can't get around it with a second account.
- **The full Aadhaar is never stored.**
  - `FarmerProfile.aadhaarHash` holds an HMAC-SHA256 of the 12 digits, keyed by the new secret `AADHAAR_HASH_KEY`, for lookup.
  - `FarmerProfile.aadhaarLast4` holds the last 4 digits, for display.
- Sign-up takes Aadhaar as its first field. The success screen shows no ID, only "नोंदणी झाली. आता आधार क्रमांकाने लॉगिन करा" and a link to login.
- The OTP rate limit (5 tries / 15 min) is keyed by the Aadhaar hash instead of the Farmer ID.
- API changes:
  - `POST /auth/farmer/signup`: body adds `aadhaar`; response is `201 {registered:true}`, not `{farmerId}`.
  - `POST /auth/farmer/otp`: body is `{aadhaar}`; response is `{sent:true, demoOtp, mobileMasked}`.
  - `POST /auth/farmer/verify`: body is `{aadhaar, otp}`.
  - `GET /me` adds `aadhaarMasked` (`XXXX XXXX 1234`).
- Demo logins (fictional numbers), OTP `123456`:
  - Sunita Pawar (no application yet): **2345 6700 0019**
  - Ramesh Jagtap (mismatch file): **2345 6700 0026**
  - Dnyaneshwar Tawre (waiting list, Baramati): **2345 6700 0214**

## 2. No Farmer ID: the application number is the shared reference

**Spec** (PRD §4, §5; Dev doc B1, B2, B5, B8, C1): an 11-digit Farmer ID identifies the farmer. It is field 1 of 7 on the apply form, shown on the officer file and on the pre-sanction letter, and keys `PriorBenefit`.

**V0:**

- **No Farmer ID exists.** The `FarmerProfile.farmerId` column is dropped. `PriorBenefit` is keyed by the farmer's user id (`farmerUserId`). No screen, API response or AI prompt carries a farmer identifier other than the name.
- **The application number is the one reference** the farmer and the officer share. Its format is **`KYA-YYYY-NNNNNN`** (Krishi Yantra Anudan), not `MDBT-YYYY-NNNNNN`. It's shown:
  - Prominently on the farmer's home card, with "अधिकाऱ्यांशी बोलताना हा क्रमांक सांगा".
  - On the apply confirmation and the farmer's file page.
  - In the pre-sanction letter heading.
- **People are referenced by name, village and mobile.**
  - The officer queue shows the farmer's name and village, plus the application number and mobile on every row.
  - The queue search finds files by **application number, name or mobile**.
- **Aadhaar last 4 digits, labelled "आधार (शेवटचे ४ अंक)"**, appear on:
  - The officer file and inspection pages.
  - The pre-sanction letter.
  - The farmer's own apply profile box.
- **Apply field 1 of 7** is the logged-in farmer's account (they no longer type or see an ID), so the farmer fills 6 fields.
- **Farmer header:** "name · village".

## 3. Login page design

**Spec** (Dev doc B1): full-height page, one centred card, app name first, language toggle in the header, site-wide footer.

**V0:** a split layout that depends on the window size:

| Window | Layout |
|---|---|
| 1200 px and wider | The scheme banner fills the full window height on the left, at its own shape and never cropped. The form column on the right takes the remaining width. The banner is 3:2 when the remaining width is at least 340 px, otherwise 4:3, otherwise 1:1. As the window narrows, the form column shrinks first, then the banner switches to a narrower image. |
| 576–1199 px | The 1:1 banner is a card beside the form card. As the window narrows, the form shrinks first, down to 300 px, then the image card. The "Log in" title is hidden in this layout; screen readers still read it. |
| Under 576 px (phones) | Form only, no image. |

- The banner images are three WebP files of about 200 KB each: `apps/web/public/login-{3x2,4x3,1x1}.webp`. Only the one shown is downloaded.
- The layout is picked from the window's width and height by a small inline script before first paint, and again on resize (`components/LoginShell.tsx`). CSS media queries can't combine width and height that way.
- The login page hides the app-shell header and footer. It has its own top row (app name + मराठी/EN toggle) and its own footer line, **"© कृषी यंत्र अनुदान"**.
  - This departs from the "one footer in the app shell, never per page" rule (PRD §10, Dev doc A3) for this one page.
- Below the form, a box points reviewers to the sample documents (§4).

## 4. Sample documents page (new)

Not in the spec.

- A public page, `/samples`, lists sample quotations, test reports, RCs, invoices and machine photos that reviewers can download and upload during the walkthrough. Each is stamped "नमुना / SAMPLE", and dates are relative to today.
- The files are rendered by the api (`apps/api/src/samples`, `GET /api/samples`, `GET /api/samples/:name`). The web route `/samples/file/[name]` passes them through.
- Links to the page: the login page box, and a "Sample documents" link in the app-shell footer.

## 5. Session expiry

**Spec** (Dev doc B1): middleware sends the farmer to `/login` with "सत्र संपले, पुन्हा लॉगिन करा".

**V0:**

- Next.js 16 renamed `middleware.ts` to `proxy.ts`, so the routing lives there.
- When the api answers 401 (expired or invalid cookie), the web sends the browser to a new route, `/session-expired`. It clears the cookie and redirects to `/login?expired=1`, which shows the message once.
- This fixed a loop where a stale cookie kept the message on screen.

## 6. FCFS selection and the taluka target year

**Spec** (Dev doc B2): lock `TalukaTarget(taluka, year)`; free the slot on reject, cancel or lapse.

**V0 adds:**

- The year is the **IST** year (`istYear`), not UTC.
- `Application.slotYear` records which year's target a held slot counts against. A slot freed after New Year goes back to the right year.
- `Application.holdsSlot` and `Application.taluka` are stored on the application.
- If a taluka has no target row for the current year, one is created automatically with the same target as the most recent year, `used = 0` (`INSERT … SELECT … ON CONFLICT DO NOTHING`).
- The hourly deadline job also selects waitlisted files whenever the target has room, for example after it is raised.

## 6a. A second circle and taluka in the seed

**Spec** (PRD §7 #2, Dev doc C5): seed data in one real taluka. One officer, `officer.saswad`, covering all six villages.

**V0 adds:** a second circle in **Baramati** taluka (Pune), with three villages (मोरगाव, सुपे, लोणी भापकर) and its own officer, **`officer.morgaon`** (same demo password).

- **Jurisdiction is visible.** Each officer sees only the files from their own villages. Opening the other circle's file returns the full 404 page.
- **The waiting list is visible.** Baramati's yearly target is full (2 of 2), so its third file is `WAITLISTED` (position 1). Purandar's target (40) still has room, so the reviewer's own first application is selected at once.
- **Villages map to talukas** in `packages/shared` (`VILLAGES[].taluka`, `talukaOfVillage`, `talukaLabel`). Sign-up derives the farmer's taluka from the chosen village. The single `TALUKA` constant is gone.

## 7. Web → api security and storage in local runs

- **Private api** (addition). On Cloud Run the api accepts only the web service's Google ID token. The web fetches it from the metadata server for the new env var `API_AUDIENCE`. The spec only said the browser never calls the api.
- **Local storage driver.** The browser talks only to the web origin, so local upload and view URLs are `/files/upload/<token>` and `/files/get/<token>` on the web. The web proxies them to the api's `/api/local-files/*`.
  - The spec had the api serve those URLs directly.
  - With `STORAGE_DRIVER=gcs` the browser still PUTs and GETs Cloud Storage directly with signed URLs, as specified.
- **Deadline job, local use.** With `SCHEDULER_SA_EMAIL=local` and `NODE_ENV` not `production`, `POST /internal/deadlines` skips the OIDC check, so it can be run by hand. Anywhere else the check is enforced.

## 8. Configuration

Changes against Dev doc C6:

| Variable | Service | Change |
|---|---|---|
| `AADHAAR_HASH_KEY` | api | **New**, required, ≥ 32 chars. Key for the Aadhaar lookup hash. Kept separate from `JWT_SECRET` so session keys can rotate without breaking logins. `infra/deploy.sh` creates it once in Secret Manager. **Never rotate it**: that would orphan every farmer login. |
| `LOCAL_STORAGE_DIR` | api | **New**, required when `STORAGE_DRIVER=local`. |
| `PORT` | api | **New**, default 8080 (Cloud Run). Local `.env.example` uses 4000. |
| `API_AUDIENCE` | web | **New**. Cloud Run audience for the web→api ID token; empty locally. |
| `DEMO_OTP` | web | Optional on the web (default empty). Used only for the login hint; the api still requires it. |
| `KYA_DB_PORT` | docker compose | **New**, optional host port for local PostgreSQL (default 5432). |

## 9. Data model

Changes against Dev doc C1:

- `FarmerProfile`: adds `aadhaarHash @unique` and `aadhaarLast4`; **drops `farmerId`**.
- `PriorBenefit`: `farmerId` is replaced by `farmerUserId`.
- `Application`: adds `taluka`, `holdsSlot`, `slotYear`.
- New table `Sequence(name, value)` for the application and pre-sanction number sequences.
- Migrations:
  - `20261208151658_init`
  - `20261208170921_slot_year`
  - `20261208180000_aadhaar_login`, written by hand: it backfills existing rows so the NOT NULL columns could be added.
  - `20261209090000_drop_farmer_id`, written by hand: it moves `PriorBenefit` to `farmerUserId`, then drops both `farmerId` columns.

## 10. Smaller changes

- **Officer counts:** `GET /officer/counts` also returns `stepTargetDays`, so the queue can show "late: 8/7 days" against the configured targets.
- **Subsidy rates:** 50% and 40% are named constants in `packages/shared` (`PRIORITY_RATE_PERCENT`, `GENERAL_RATE_PERCENT`). The rule itself is as in B10.
- **Master data:** the power tiller is labelled "रोटरीसह पॉवर टिलर / Power tiller with rotary", with HP range "8 HP+". Ceilings stay illustrative, as the spec allows.
- **Seed data:**
  - 20 files instead of "about 15": 17 in Purandar and 3 in Baramati (§6a).
  - **All 13 statuses are covered**, including `WAITLISTED`.
  - Document images are rendered by code at seed time (the same renderer as §4) instead of stored PNGs in `prisma/seed-assets/`.
- **Farmer privacy:** the farmer's file view doesn't include the AI-extracted quotation price (internal AI output, Dev doc A4). Officers see it.
- **AI facts use India time.** Photo capture times and event times sent to Claude are formatted as IST (`YYYY-MM-DD HH:MM IST`), so the dates it quotes match what the officer sees.
- **README screenshots** are in `docs/screenshots/`.

## 10a. Local run: one command

**Spec** (Dev doc C7): `docker compose` starts PostgreSQL only; the api and web run with `pnpm dev` after copying env files, migrating and seeding.

**V0:** `docker compose up --build` runs the whole app at http://localhost:3000.

- **Services:** PostgreSQL; a one-off `init` job (migrations, then the seed only when the database is empty, via `seed.js --if-empty`); the api; the web; and an hourly `deadlines` job standing in for Cloud Scheduler.
- **Data persists** across restarts. `docker compose down -v` resets it.
- **Anthropic key:** reviewers supply their own as `ANTHROPIC_API_KEY` in a git-ignored `.env`. Without it the app still works; new AI checks show the "AI unavailable" state.
- **Demo-only values:** the compose file holds fixed, public development values for the session and Aadhaar hash keys. Deployment generates real ones.
- **Database port:** not published by default, so a reviewer's own PostgreSQL on 5432 doesn't block startup. `docker-compose.db.yml` publishes it for development without Docker.
- **Develop without Docker:** the `pnpm dev` path remains, with the web on :3300.
- **Fixes found while testing it:** redirects from `/session-expired` and `/files/doc/…` use relative `Location` headers (they pointed at the container bind address, `0.0.0.0:8080`, which would also break on Cloud Run); `COOKIE_SECURE=false` lets the production web build keep a session over plain `http://localhost`.

## 11. Deployment: scale to zero, Neon instead of Cloud SQL

**Spec** (PRD §7, Dev doc C8): Cloud Run, Cloud SQL (PostgreSQL 16), Cloud Storage, Secret Manager and Cloud Scheduler in `asia-south1`; the deadline job runs hourly.

**V0**, decided by Sankalp on 10 Dec 2026: everything must have zero running instances when idle, and deployment is plain `gcloud` (`infra/deploy.sh`), with no CI/CD.

- **Database: Neon free plan** (serverless PostgreSQL 16, `aws-ap-southeast-1`, fixed 0.25 CU) instead of Cloud SQL. Cloud SQL is a VM that runs and bills all the time; Neon sleeps after 5 idle minutes and needs no card. The connection string is a Secret Manager secret.
- **Region `asia-southeast1` (Singapore)** instead of `asia-south1`. Neon has no India region, so the services sit next to the database: each page pays the India–Singapore trip once, not once per query.
- **Deadline job every 6 hours** instead of hourly. Deadlines are in days, and each run wakes the database for about 5 minutes, which counts against Neon's 100 free compute-hours a month.
- **Both Cloud Run services** run with `--min-instances 0` and `--max-instances 1`.
- **Every resource and secret is prefixed `kya`.** The deployment shares the `latencot-apps` project with other apps.
- **The image registry** keeps the 2 newest images per service.
- **`.gcloudignore`** keeps `.env` files out of the Cloud Build upload.
- **Custom domain** `kenpath-task.sankalppol.com` through Cloud Run domain mapping (free, Google-managed certificate). A load balancer would cost money while idle.

## 12. Unchanged locked decisions (PRD §2)

All unchanged:

- Service: MahaDBT farm machinery subsidy, implements only.
- Marathi first, with an English toggle.
- Two roles.
- Stack: Next.js, Tailwind, NestJS, Prisma, PostgreSQL.
- AI: Claude `claude-sonnet-5-5`, structured outputs, effort `medium`.
- Hosting target: GCP Cloud Run (`asia-southeast1` instead of `asia-south1`; see §11).
- Workflow statuses, the transition table, the three officer steps and the AI guardrails.
