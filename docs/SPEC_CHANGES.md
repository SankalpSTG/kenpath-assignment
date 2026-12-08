# Spec changes in V0

What the V0 build adds to, changes in, or leaves out of the two spec documents:
`docs/kenpath-prd.pdf` (PRD v3) and `docs/kenpath-dev-docs.pdf` (Developer Documentation).
Anything not listed here is built as the spec says.

V0 status, 9 Dec 2026: runs locally only. It is not deployed to GCP yet; Sankalp decided to test locally first.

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

## 2. Farmer ID removed as a concept (decided; partly built)

**Decided:**

- The Farmer ID is only a database key and is never shown to anyone.
- The **application number** is the one reference the farmer and the officer share.
- People are referenced by **name, village and mobile**.
- Officer screens show the Aadhaar last 4, labelled "आधार (शेवटचे ४ अंक)".

**In V0:** see §11. The Farmer ID still exists and is still shown on some screens.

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

- `FarmerProfile`: adds `aadhaarHash @unique` and `aadhaarLast4`. `farmerId` is still there in V0 (see §11).
- `Application`: adds `taluka`, `holdsSlot`, `slotYear`.
- New table `Sequence(name, value)` for the application and pre-sanction number sequences.
- Migrations:
  - `20261208151658_init`
  - `20261208170921_slot_year`
  - `20261208180000_aadhaar_login`, written by hand: it backfills existing rows so the NOT NULL columns could be added.

## 10. Smaller changes

- **Officer counts:** `GET /officer/counts` also returns `stepTargetDays`, so the queue can show "late: 8/7 days" against the configured targets.
- **Subsidy rates:** 50% and 40% are named constants in `packages/shared` (`PRIORITY_RATE_PERCENT`, `GENERAL_RATE_PERCENT`). The rule itself is as in B10.
- **Master data:** the power tiller is labelled "रोटरीसह पॉवर टिलर / Power tiller with rotary", with HP range "8 HP+". Ceilings stay illustrative, as the spec allows.
- **Seed data:**
  - 17 files instead of "about 15".
  - Every status is covered **except `WAITLISTED`**. A file is waitlisted only while the taluka target is full, and a full target would also waitlist the reviewer's first application. The README explains how to see the waitlist.
  - Document images are rendered by code at seed time (the same renderer as §4) instead of stored PNGs in `prisma/seed-assets/`.
- **Farmer privacy:** the farmer's file view doesn't include the AI-extracted quotation price (internal AI output, Dev doc A4). Officers see it.

## 11. Known gaps in V0 (decided, not yet built)

- The **Farmer ID is still shown** in a few places: the farmer header ("Sunita Pawar · 27100000001 · Saswad"), the apply page profile box, the pre-sanction letter and the officer file. The `farmerId` column and the `PriorBenefit.farmerId` key also still exist.
- **Application numbers are still `MDBT-YYYY-NNNNNN`.** The agreed format is **`KYA-YYYY-NNNNNN`**.
- Not built yet:
  - On the farmer home card, the application number shown prominently with "अधिकाऱ्यांना हा क्रमांक सांगा".
  - Officer queue search by mobile. It searches by name and application number today.
  - The labelled Aadhaar last 4 on the officer file and inspection pages.
- **README and `docs/VIDEO_SCRIPT.md`** still describe Farmer ID logins (27100000001 / 27100000002), and the README still has the `_LIVE_URL_` placeholder.
- **Only one officer** (`officer.saswad`) is seeded, so no one can log in to see that one officer can't open another circle's files. The api does enforce it (404).
- **Not deployed to GCP.** PRD §7 and §11 expect the acceptance checks on the live URL.

## 12. Unchanged locked decisions (PRD §2)

All unchanged:

- Service: MahaDBT farm machinery subsidy, implements only.
- Marathi first, with an English toggle.
- Two roles.
- Stack: Next.js, Tailwind, NestJS, Prisma, PostgreSQL.
- AI: Claude `claude-sonnet-5-5`, structured outputs, effort `medium`.
- Hosting target: GCP `asia-south1`.
- Workflow statuses, the transition table, the three officer steps and the AI guardrails.
