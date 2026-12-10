# कृषी यंत्र अनुदान · Krishi Yantra Anudan

A Marathi-first workflow app for the **MahaDBT farm machinery subsidy** in Maharashtra. Farmers apply and upload documents; the village-level agriculture field officer (**सहाय्यक कृषी अधिकारी**) scrutinises the file, does the spot inspection on a phone and recommends payment. Claude assists at every officer step, and the officer always makes the final call.

> Kenpath take-home · Full Stack Engineer · Built for Purandar taluka, Pune district · Changes from the PRD and developer docs: [docs/SPEC_CHANGES.md](docs/SPEC_CHANGES.md)

| | |
|---|---|
| **Live app** | **https://kenpath-task.sankalppol.com** (Cloud Run, Singapore; scales to zero, so the first page after an idle spell takes a few seconds). To run it yourself: `docker compose up --build`, then open http://localhost:3000 (section 6). |
| **Officer login** | User ID `officer.saswad` · Password `Saswad@2026` (सासवड मंडळ, Purandar: 17 seeded files) |
| **Second officer** | User ID `officer.morgaon` · Password `Saswad@2026` (मोरगाव मंडळ, Baramati: cannot see Purandar files, and vice versa) |
| **Demo farmer (no application yet)** | Aadhaar `2345 6700 0019` (Sunita Pawar) · OTP `123456` |
| **Farmer with the seeded mismatch file** | Aadhaar `2345 6700 0026` (Ramesh Jagtap) · OTP `123456` |
| **Farmer on the waiting list** | Aadhaar `2345 6700 0214` (Dnyaneshwar Tawre, Baramati) · OTP `123456` |
| **Sample documents to upload** | `/samples`: the step-by-step guide below, files made out to the logged-in farmer, and demo files (all stamped "नमुना / SAMPLE") |

The Aadhaar numbers are fictional; they pass the Aadhaar checksum but belong to no one. Application numbers look like `KYA-2026-000001`: that number is what the farmer and the officer use to refer to a file.

The UI is Marathi by default. Use **EN** in the header to switch to English, and **मराठी** to switch back.

### Try the whole flow, step by step

Works the same on the live app and on a local run (`docker compose up --build`, then http://localhost:3000). The same guide, in English and Marathi, is on the **Sample documents** page (`/samples`, linked in the footer of every page and from the login page), together with the files to upload.

**1. Create your farmer account**

1. Open the site. You land on the **Log in** page. If it is in Marathi, click **EN** at the top right.
2. Under the green **Log in** button you see "New farmer?". Click **Register** next to it.
3. In **Aadhaar number** type a fictional number nobody has used yet, for example **2345 6700 9025**. More you can use: 2345 6700 9018, 2345 6700 9039, 2345 6700 9041, 2345 6700 9056, 2345 6700 9060, 2345 6700 9073, 2345 6700 9087, 2345 6700 9094, 2345 6700 9104, 2345 6700 9115, 2345 6700 9127. A random 12-digit number is refused, because Aadhaar numbers have a check digit. If it says the number is already registered, use the next one.
4. **Full name**: any name in English letters, for example Ganesh Shinde. **Mobile**: any 10-digit number starting with 6, 7, 8 or 9 that nobody has used, for example 9876500025.
5. **Village**: choose **Saswad** (Saswad, Jejuri, Walhe, Nira, Pisarve and Kodit belong to the officer you will log in as later). **Gender**: any. **Category**: **General**. **Small/marginal landholder**: click **Yes**.
6. Under **Land: survey no. · area (ha)** type **112/2** in the first box and **0.80** in the second. **Own a tractor?**: click **Yes** (the rotavator is pulled by a tractor).
7. Click the green **Register** button at the bottom. You see "Registered". Click **Log in**.

**2. Log in as the farmer**

1. On the **Log in** page keep the **Farmer** tab selected (top of the white box).
2. Type your Aadhaar number in **Aadhaar number** and click **Send OTP**.
3. In **OTP** type **123456** (the yellow note "Demo: OTP 123456" shows it) and click **Log in**.
4. You see "Hello, your name". Your name and village are at the top left, **Log out** is at the top right.

**3. Apply for a rotavator**

1. Click **+ New application**.
2. **Main component** is already **Farm machinery / implements**. In **Item** choose **Tractor-drawn implements**. **Wheel drive type** fills itself in (**2WD**).
3. **HP range**: **35-40 HP**. **Machine / implement type**: **Land preparation**. **Machine / implement name**: **Rotavator (6 ft)**. A green box shows the indicative subsidy: 50%, at most ₹42,000.
4. Tick **I will not buy the machine before pre-sanction**, then click **Submit application (fee ₹23.60)**. The fee is only a demo; nothing is charged.
5. You see "Application submitted", your application number (KYA-2026-…) and "You have been selected".

**4. Save your sample documents**

1. Open the sample documents page: click **Sample documents** at the bottom left of any page (in the grey footer).
2. While you are logged in as a farmer, the green box "Documents in your name" at the top lists files made out to you. Click each of these to save it: **Quotation**, **Machine test report**, **Tractor RC** and **Purchase invoice**.
3. In the "Demo files" box, also save **Machine photo**. The officer uses it in part 8.

**5. Upload the documents**

1. Click **Krishi Yantra Anudan** at the top left to go home. On your application card click **Upload documents**.
2. Under **1. Dealer quotation** click **Choose file** and pick the quotation you saved. The box turns green and shows the file name with a ✓.
3. Do the same under **2. Machine test report** (pick the test report) and **3. Tractor RC** (pick the RC). On a phone, **Take photo** opens the camera instead.
4. Scroll down and click **Submit documents**. The status changes to **Document scrutiny**.
5. Click **Log out** at the top right.

**6. Officer: check the documents with AI**

1. On the **Log in** page click the **Officer** tab. **User ID** is already **officer.saswad**. Type the **Password** **Saswad@2026** and click **Log in**.
2. You see "Pending applications" with four boxes at the top: **Document scrutiny**, **Spot inspection**, **Payment recommendation**, **Waiting on farmer**. **Document scrutiny** is selected. Find your name in the list and click it.
3. On the right, the purple **AI assistance** panel reads the documents (15 to 40 seconds). Then it shows a summary and a list of checks with ✅. Click an "Open …" link under a check to see that document on the left.
4. Click **Forward · pre-sanction** at the bottom right (the AI outlines the action it suggests in purple). A box shows the indicative subsidy, ₹42,000. Click **Issue pre-sanction**.
5. The file leaves your list. Click **Log out**.

**7. Farmer: upload the invoice**

1. Log in as the farmer again (part 2). Your card says "Pre-sanctioned · pending invoice upload". Click **Upload invoice**.
2. Optional: click **View / download pre-sanction letter** to see the letter.
3. Under **Purchase invoice (GST bill)** click **Choose file** and pick the invoice you saved. Scroll down and click **Submit invoice**.
4. Click **Log out**.

**8. Officer: spot inspection**

1. Log in as the officer (part 6, step 1). Click the **Spot inspection** box at the top, then your name.
2. Click the green **Start spot inspection** button. The AI compares the invoice with the quotation and the pre-sanction (up to 40 seconds).
3. Scroll to **Machine photo (with location)** and click **Take photo**. On a computer this opens a file picker: choose the **Machine photo** you saved. If the browser asks to know your location, click **Allow**. The photo appears with 📍 and coordinates. (If you blocked location: click the icon left of the web address → Location → Allow, then try again.)
4. Under **Checklist (official report format)** click **Yes** for all five questions.
5. **Serial No.** and **Bill amount (incl. GST, ₹)** are filled in by the AI from the photo and the invoice; just check them. Type a line in **Observation notes**, for example "Machine new, in use on the farm."
6. Click **Draft report with AI**. A report in Marathi appears in the box below in about 20 seconds; you can edit it.
7. Click **Inspection done · forward** at the bottom, then **Forward**.

**9. Officer: approve the subsidy**

1. Click the **Payment recommendation** box at the top, then your name.
2. The green box on the right is calculated by code, not AI: bill ₹98,200 × 50% = ₹49,100, capped at the ceiling, so the subsidy is **₹42,000**. Below it is the AI summary of the whole file.
3. The AI may suggest **Return for re-inspection**, because in this demo the machine was bought on the same day as the pre-sanction. The AI only suggests; the officer decides. Click **Approve subsidy · ₹42,000** at the bottom right, then **Approve**.
4. The file now shows **Fund disbursed**. Click **Log out**.

**10. Farmer: see the payment**

1. Log in as the farmer. Your card shows **Fund disbursed**, "The subsidy has been paid to your account" and ₹42,000.
2. Click **View details** to see the full history of the file.

**11. Optional: watch the AI catch a wrong document**

1. Register a second farmer (part 1, with the next Aadhaar and mobile number): a farmer can get the same machine only once in 10 years. Apply for the rotavator again (part 3).
2. In part 5, under **2. Machine test report** upload **Wrong test report** (RV-6X) instead of the right one, and submit.
3. As the officer, open the file. The AI shows ❌ for "Test report matches the quotation" (the report is for RV-6X, the quotation is for RV-6) and outlines **Send back to farmer**.
4. Click **Send back to farmer**. The AI has written the reason for the farmer (you can edit it) and ticked **Machine test report**. Click **Send back**.
5. As the farmer, the card says "Documents sent back" with the reason. Click **Replace documents**, then under **1. Machine test report** click **Choose file**, pick the right test report and click **Submit again**.
6. As the officer, the file is back in **Document scrutiny**, marked **Resubmitted**. Continue from part 6, step 3.

**12. Running it without an Anthropic API key?**

1. Everything still works. Where the AI would answer, the purple panel says "AI unavailable, please check manually". Look at the documents yourself and click the same buttons.
2. In the spot inspection, type the serial number **RV6-24-60218** and the bill amount **98200** yourself, and write the report in the report box.

### Screenshots (Marathi mode)

| | |
|---|---|
| ![Login: Aadhaar + OTP](docs/screenshots/01-login.jpg) | ![Officer queue: counts per step, flags, search by application no. / name / mobile](docs/screenshots/04-officer-queue.jpg) |
| Login: Aadhaar + OTP | Officer queue: counts per step, flags, search by application no., name or mobile |
| ![Step 1: Claude finds the RV-6 / RV-6X mismatch](docs/screenshots/05-step1-ai-scrutiny.jpg) | ![Step 3: subsidy calculated by code, AI summary](docs/screenshots/06-step3-payment.jpg) |
| Step 1: Claude finds the RV-6 / RV-6X mismatch and suggests sending back | Step 3: the subsidy is calculated by code; Claude summarises the file |
| ![Farmer home: application number to quote to the officer](docs/screenshots/02-farmer-home.jpg) | ![Pre-sanction letter (demo)](docs/screenshots/03-presanction-letter.jpg) |
| Farmer home: the application number to quote to the officer | Printable pre-sanction letter, marked demo |

<img src="docs/screenshots/07-step2-inspection-phone.jpg" alt="Step 2: spot inspection on a phone" width="280">

Step 2 on a phone: spot inspection with the AI invoice check.

---

## 1. The problem and who it affects

Farm mechanisation subsidies in Maharashtra run through the MahaDBT farmer portal. A farmer buying a tested implement (rotavator, power tiller, seed drill, sprayer, reaper…) gets 40–50% of the price, within a ceiling, paid by DBT. Every application goes back and forth between the farmer and the department several times before the money moves.

**Who it affects**

- **The सहाय्यक कृषी अधिकारी** (formerly कृषी सहाय्यक) covers many villages. They scrutinise documents, visit each farm for the spot inspection (मोका तपासणी) and recommend payment.
- **Farmers.** They must upload the right documents within 10 days, buy within 30 days of pre-sanction with their own money, and then wait for the subsidy.

**What goes wrong today**

- The officer has no single view of what is waiting on them, how long each file has waited, or which files are about to miss a deadline.
- Send-back reasons are short free-text remarks. Farmers resubmit the wrong thing, and the file bounces again.
- The quotation, test report, invoice and the physical machine are cross-checked by hand. A suffix like `RV-6` vs `RV-6X` is easy to miss.
- The inspection report is written up after the visit, and the subsidy is worked out by hand against category ceilings.
- Farmers cannot easily see what is pending from their side, or by when.

## 2. What the app does: the workflow

The workflow mirrors the real MahaDBT statuses (sources: the MahaDBT farmer manual and FAQ, the MahaIT scrutiny desk manual, the 2025-26 farm mechanisation guidelines, and GR of 14 Oct 2026).

```
Apply → Selected (FCFS within taluka target) → Upload documents ⇄ STEP 1 Document scrutiny → Pre-sanction
      → Upload invoice ⇄ STEP 2 Spot inspection → STEP 3 Payment recommendation → Fund disbursed
                                     (Reject is possible at every officer step; ⇄ = send back with a reason)
```

| # | Who | Status | What happens in the app |
|---|---|---|---|
| 1 | Farmer | — | Sign up (stands in for AgriStack) and log in with **Aadhaar + OTP** (the PRD said Farmer ID; farmers know their Aadhaar, not a system ID). One Aadhaar = one account; only a keyed hash and the last 4 digits are stored. Apply using the 7 MahaDBT fields through cascading selects. The indicative subsidy is shown live, and the fee is simulated. |
| 2 | System | `WAITLISTED` → `PENDING_DOCUMENT_UPLOAD` | First come, first served against the taluka target, in the same transaction. A slot freed by a reject, cancel or lapse selects the oldest waitlisted file. |
| 3 | Farmer | `PENDING_DOCUMENT_UPLOAD` | Upload the quotation, test report and tractor RC (for tractor-drawn items) within 10 days. Photos are compressed in the browser and sent straight to Cloud Storage. |
| 4 | **Officer · Step 1** | `DOCUMENT_SCRUTINY` | **Claude reads the documents** and returns a checklist with evidence, a suggested action and a drafted Marathi reason. The officer forwards (pre-sanction issued), sends back (ticking the documents to redo) or rejects. |
| 5 | Farmer | `DOCUMENTS_SENT_BACK` | Sees the exact reason and only the documents to replace. Resubmit stays disabled until those are re-uploaded. |
| 6 | System | `PENDING_INVOICE_UPLOAD` | A printable pre-sanction letter (marked डेमो), the indicative subsidy and a 30-day countdown. |
| 7 | Farmer | `PENDING_INVOICE_UPLOAD` | Buys the tested model and uploads the GST invoice. |
| 8 | **Officer · Step 2** | `SPOT_INSPECTION` | Phone-first. **Claude compares the invoice with the quotation**; date checks are done in code. The officer takes a geo-tagged photo, answers the official checklist, dictates notes (Marathi voice input), and **Claude drafts the official inspection report**. The officer forwards, sends the invoice back, or rejects. |
| 9 | **Officer · Step 3** | `PAYMENT_RECOMMENDATION` | The subsidy is **calculated by code**: `min(round(rate × bill), ceiling)`. **Claude summarises the whole file** and lists open issues. The officer approves, returns the file for re-inspection, or rejects. |
| 10 | System | `FUND_DISBURSED` | DBT is simulated. The farmer's card turns green with the amount. |

Deadlines run as a scheduled job (Cloud Scheduler, every 6 hours): no documents in 10 days → `SLA_CANCELLED`; no invoice within pre-sanction validity → `PRESANCTION_LAPSED`. Both free the slot.

**Officer queue.** Files are grouped by step (छाननी, मोका तपासणी, शिफारस) plus a read-only *waiting on farmer* tab. Flagged files come first, and each row shows why it is flagged:

- **AI: समस्या**: the AI suggests send back or reject
- **पुन्हा सादर**: resubmitted after a send-back
- **उशीर**: past the step target (scrutiny 7 days, inspection 7, payment 3)
- **मुदत जवळ**: a farmer deadline within 3 days

After the flags, the longest-waiting files come first.

**History.** Every transition is written to an append-only event log, with actor, time, from/to status, reason, document versions and the AI suggestion the officer saw. Both roles see a timeline. The officer's view also shows AI events and what the officer did with each one (वापरली / बदलली / दुर्लक्षित: used / edited / ignored).

## 3. Where AI helps, and why

| Where | What Claude does | Why it genuinely helps |
|---|---|---|
| Step 1 · Document scrutiny | Reads the quotation, test report and RC (images/PDFs). Extracts dealer, GSTIN, model, price, institute, report number and validity. Checks them against the application, the tested-model list, the approved institutes and the prior-benefit fact. Returns 9–10 checks with Marathi evidence, a suggested action, the documents to redo and a drafted reason. | Reading scans and cross-checking fields is the slowest and most error-prone part of scrutiny. In testing it caught `RV-6` vs `RV-6X` on its own. |
| Step 2 · Invoice check | Reads the GST invoice and compares model, dealer, GSTIN and amount with the quotation. (Invoice date vs pre-sanction is checked **in code**.) | Mismatches are caught at the farm, not weeks later. In testing it flagged an invoice from a different dealer than the quotation. |
| Step 2 · Inspection report | Turns the checklist, the officer's informal Marathi notes (typed or spoken) and the invoice check into the formal मोका तपासणी अहवाल, plus a list of concerns. | Nothing is retyped after the visit. The report is ready before the officer leaves the farm. |
| Step 3 · Payment | Summarises the whole file journey and lists unresolved issues. **It never produces the amount.** | Nothing is missed at the last step, and the money is deterministic. |
| Every send back / reject | Drafts the reason in simple Marathi, naming the exact document and the exact fix. | A clear reason lets the farmer fix the file in one go. |
| Queue | Shows a one-line Marathi summary and an AI flag per file. | The officer sees what a file needs without opening it. |

**Guardrails**

- **Structured outputs only.** Each call uses a zod schema through `messages.parse`.
- **AI never changes a status.** `AiService` has no access to `WorkflowService`. Only an officer action (or the deadline job) can call `transition()`.
- **Everything is stored.** Every AI result is saved with the inputs it saw (document ids and versions plus facts), the model, latency, tokens, and the officer's disposition (USED / EDITED / IGNORED).
- **Failures are visible.** If Claude fails or refuses, the panel says "AI उपलब्ध नाही, कृपया स्वतः तपासा" and the officer works the file manually. Actions are never blocked by AI.
- **Document text is treated as data, never as instructions.** This is stated in every system prompt.
- **Results are cached** by a hash of their inputs. Re-opening a file costs nothing; a new document version triggers a fresh check.

## 4. Measuring impact

Everything below comes from the event log the app already writes, so a pilot needs no extra instrumentation.

| Measure | How (from `Event`) | Why it matters |
|---|---|---|
| Days from application to fund disbursed, and days in each step | `APPLIED` → `FUND_DISBURSED`; time between status-changing events | Slow processing is the core problem in the brief. This shows where the time goes. |
| Send-backs per file | count of `SENT_BACK` per application | Shows whether clearer, AI-drafted reasons let farmers fix a file in one go. |
| Pre-sanctions lapsed, SLA cancellations | `PRESANCTION_LAPSED`, `SLA_CANCELLED` | These are farmers who lost the subsidy because a deadline slipped. The queue's deadline flags target this. |
| Files completed per officer per week | officer `FORWARDED` / `PAYMENT_APPROVED` by actor | Measures officer capacity across many villages. |
| AI used / edited / ignored, per step | `data.aiDisposition` on officer events | Shows where the AI is trusted and where it is wrong. This is the signal for improving prompts. |

**Pilot design.** Run in one taluka for four weeks. Compare against the same taluka's MahaDBT timestamps for the same weeks of the previous season. Target outcomes: a lower median for application → disbursal, under 1.3 send-backs per file, and zero lapses caused by a missed deadline.

**Why it will work.** The delays sit in reading documents, re-entering data and repeated send-backs. Those are exactly the parts the tool takes over. Decisions stay with the officer, so the tool fits existing accountability, and nothing about the legal process changes.

## 5. Main technical decisions

```
Browser (phone/desktop) ──HTTPS──▶ web: Next.js 16 on Cloud Run ──server-to-server (ID token)──▶ api: NestJS 11 on Cloud Run ──▶ Neon (serverless PostgreSQL 16)
        │                                (all pages SSR, server actions)                             │      ├──▶ Cloud Storage (private bucket)
        └────────── signed-URL PUT/GET ────────────────────────────────────────────────────────────────▶ Cloud Storage    ├──▶ Anthropic API (Claude Sonnet 5.5)
                                                                    Cloud Scheduler ──OIDC──▶ api /internal/deadlines (every 6 h)
```

- **Monorepo (pnpm workspaces).** `packages/shared` holds the status/action enums, **the state machine as data** (`workflow.ts`), zod request schemas, the AI output schemas, the subsidy formula and the API DTO types. Both apps import it, so the web shows exactly the buttons the backend will accept.
- **One function changes status.** `WorkflowService.transition()` runs in a single transaction. It locks the row (`SELECT … FOR UPDATE`), checks the status the user saw (`expectedStatus` → `409 workflow.stale`), looks up the transition table, runs the guard, applies the effect, writes the events, and records the AI disposition. Send back and reject without a reason are refused by the backend.
- **The event log is append-only.** The events service exposes only `append()`. There is no update or delete path.
- **The browser talks only to the web.** Pages are server components that load data through a server-only typed client. Mutations are server actions. The session JWT lives in an httpOnly cookie on the web origin and is never in a response body. There is no CORS surface. The api is **not publicly invokable**: Cloud Run IAM admits only the web and scheduler service accounts.
- **Uploads go browser → Cloud Storage directly**, through V4 signed URLs bound to the exact content type and a `0–5 MB` length range. Rural uploads are slow, and routing them through two services would double the transfer. Images are compressed in the browser (1600 px, JPEG 0.8, EXIF stripped) and a SHA-256 is recorded. The api verifies the stored object's size and type before accepting it. A `local` storage driver with HMAC-signed tokens makes local development work without GCP.
- **404, never 403.** Anything outside the user's role or jurisdiction (officer ↔ villages) returns 404, and the web renders the full not-found page.
- **AI.** Claude Sonnet 5.5 (`claude-sonnet-5-5`, one constant in `apps/api/src/ai/ai.client.ts`), with effort `medium`, structured outputs, and a cached system prompt. Documents are sent as image/PDF blocks with a label for each. Server-side fallback on refusal is enabled. Typed SDK errors map to translated error keys.
- **Money and dates.** Integer rupees and en-IN grouping. Dates are stored in UTC and shown in Asia/Kolkata. Digits are Latin in both languages, so IDs and amounts stay copyable.
- **Language.** next-intl reads the locale from a `lang` cookie (default `mr`). `mr.json` and `en.json` have identical keys. Labels are Marathi; values the user types (names, mobile, IDs, survey and serial numbers) are typed in English, one field each. AI text is Marathi because the farmer reads the reasons.
- **Configuration.** Every environment variable is validated with zod at boot, and a missing value stops the process with a clear message.
- **Styling rules.** Tailwind with no margins anywhere (flex/grid `gap` and spacer elements instead), symmetric padding only, `cursor-pointer` on every clickable element, one footer in the app shell (the login page has its own one-line footer), and 44 px touch targets. Every officer screen works at 360 px.

**Simplified on purpose (v1).** Each stage has one officer desk; the taluka officer's second sign-off is a documented next step. AgriStack, Aadhaar e-KYC, OTP SMS, fee payment and DBT are simulated. Ceilings and tested models are seeded master data (fictional makers, illustrative ceilings). There is no offline mode or SMS yet.

**Seed coverage.** 20 files cover every status. 17 are in Purandar taluka (officer.saswad). Three are in Baramati taluka (officer.morgaon), whose yearly target is full, so one of them is on the waiting list while the Purandar demo farmer is still selected at once.

## 6. Run it locally

### One command (Docker)

Requirements: Docker with Compose v2 (Docker Desktop, or Docker Engine with the compose plugin).

```bash
git clone https://github.com/SankalpSTG/kenpath-assignment.git
cd kenpath-assignment
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env   # optional: your own Anthropic key, for live AI checks
docker compose up --build
```

Open **http://localhost:3000** and log in with the demo logins at the top of this README.

- **What it starts:** PostgreSQL, then a one-off job that runs the migrations and seeds the demo data, then the api, the web app, and an hourly deadline job (standing in for Cloud Scheduler). The first build takes a few minutes.
- **Your data is kept** across restarts; the seed runs only on an empty database. `docker compose down -v` deletes everything, so the next `up` starts from the seed again.
- **Without an API key** everything still works end to end. The seeded files show their stored AI results, and a new AI check shows "AI उपलब्ध नाही" so the officer works the file by hand, as the app does when Claude fails.
- **Port 3000 taken?** `KYA_WEB_PORT=3001 docker compose up --build`, then open http://localhost:3001.
- **Run the deadline job now** instead of waiting an hour: `docker compose exec api node -e "fetch('http://localhost:8080/api/internal/deadlines',{method:'POST'}).then(r=>r.text()).then(console.log)"`.

The values in `docker-compose.yml` (session key, Aadhaar hash key, officer password) are fixed public values for this local demo only. Deployment generates real ones in Secret Manager.

### Develop without Docker

Requirements: Node 22+, pnpm 10, Docker (for PostgreSQL only).

```bash
pnpm install
docker compose -f docker-compose.yml -f docker-compose.db.yml up -d db   # PostgreSQL on 127.0.0.1:5432 (KYA_DB_PORT to change)
cp apps/api/.env.example apps/api/.env     # set ANTHROPIC_API_KEY
cp apps/web/.env.example apps/web/.env
pnpm --filter @kya/shared build
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm --filter api seed                     # resets the database, seeds both circles, prints the demo logins
pnpm dev                                   # api :4000, web http://localhost:3300
```

Run the deadline job by hand: `curl -X POST localhost:4000/api/internal/deadlines` (with `SCHEDULER_SA_EMAIL=local`, outside production only).

**Deploy to Google Cloud** with `gcloud` only, no CI/CD. Cloud Run, Cloud Storage, Secret Manager and Cloud Scheduler, in region `asia-southeast1` (Singapore). The database is a free [Neon](https://neon.com) Postgres project in `aws-ap-southeast-1`, next to the services.

```bash
PROJECT_ID=<project> ANTHROPIC_API_KEY=<key> SEED_OFFICER_PASSWORD=<password> DATABASE_URL=<neon direct connection string> ./infra/deploy.sh
```

Add `CUSTOM_DOMAIN=kenpath-task.sankalppol.com` to keep the custom domain: the script maps it to the web service (free Cloud Run domain mapping, Google-managed HTTPS) and allows it in the bucket CORS. The domain must be verified for the gcloud account, with a CNAME to `ghs.googlehosted.com`.

**Everything scales to zero when idle,** so an unused deployment costs close to nothing:

- Both Cloud Run services run with `--min-instances 0`. The api is private: only the web and the scheduler may call it.
- Migrations and the seed are Cloud Run jobs: they run once, then stop.
- Neon's compute sleeps after 5 idle minutes and wakes on the next query in under a second. It is fixed at 0.25 CU, within the free plan's 100 compute-hours a month.
- The deadline job runs every 6 hours, not hourly: its deadlines are counted in days, and each run wakes the database for about 5 minutes.

The script is idempotent and safe to re-run; `SKIP_INFRA=1` only rebuilds and redeploys, and `SKIP_SEED=1` keeps the data. It does the following:

1. Enables the APIs.
2. Creates the image registry (it keeps the 2 newest images), the private bucket, the service accounts and IAM.
3. Creates the secrets. Every name is prefixed `kya`, so it can share a project.
4. Builds both images with Cloud Build. `.gcloudignore` keeps `.env` files out of the upload.
5. Runs the migrate and seed jobs.
6. Deploys both services, then sets CORS and `WEB_ORIGIN`.
7. Creates the scheduler job.

## Repository layout

```
apps/web        Next.js (App Router) — pages, server actions, lib/api (server-only client), messages/mr.json + en.json
apps/api        NestJS — auth, applications, workflow (state machine), uploads, officer queue, ai, deadlines, events
                prisma/schema.prisma + migrations · src/seed (demo seed) · src/samples (sample document renderer)
packages/shared enums, transition table, zod schemas, AI schemas, subsidy formula, API types
infra/          deploy.sh (gcloud), cors.json
docs/           PRD, developer documentation, SPEC_CHANGES.md, VIDEO_SCRIPT.md, screenshots/
```
