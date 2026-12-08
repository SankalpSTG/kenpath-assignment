#!/usr/bin/env bash
# Deploys Krishi Yantra Anudan to Google Cloud (Dev doc C8). Idempotent: safe to re-run.
#   PROJECT_ID=my-project ANTHROPIC_API_KEY=sk-ant-... SEED_OFFICER_PASSWORD=... ./infra/deploy.sh
# Steps can be skipped with SKIP_INFRA=1 (only rebuild + redeploy) or SKIP_SEED=1.
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-asia-south1}"
REPO=kya
DB_INSTANCE=kya-db
DB_NAME=kya
DB_USER=kya
BUCKET="kya-docs-${PROJECT_ID}"
API_SA="kya-api@${PROJECT_ID}.iam.gserviceaccount.com"
WEB_SA="kya-web@${PROJECT_ID}.iam.gserviceaccount.com"
SCHED_SA="kya-scheduler@${PROJECT_ID}.iam.gserviceaccount.com"
TAG="$(date +%Y%m%d-%H%M%S)"
AR="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
g() { gcloud --project "$PROJECT_ID" --quiet "$@"; }
secret() { # name value
  if g secrets describe "$1" >/dev/null 2>&1; then printf '%s' "$2" | g secrets versions add "$1" --data-file=- >/dev/null
  else printf '%s' "$2" | g secrets create "$1" --replication-policy=automatic --data-file=- >/dev/null; fi
}

if [[ "${SKIP_INFRA:-0}" != 1 ]]; then
  : "${ANTHROPIC_API_KEY:?set ANTHROPIC_API_KEY}"
  : "${SEED_OFFICER_PASSWORD:?set SEED_OFFICER_PASSWORD}"
  echo "== 1. APIs"
  g services enable run.googleapis.com sqladmin.googleapis.com storage.googleapis.com secretmanager.googleapis.com \
    artifactregistry.googleapis.com cloudbuild.googleapis.com cloudscheduler.googleapis.com iamcredentials.googleapis.com

  echo "== 2. Artifact Registry"
  g artifacts repositories describe "$REPO" --location "$REGION" >/dev/null 2>&1 || \
    g artifacts repositories create "$REPO" --repository-format=docker --location "$REGION"

  echo "== 3. Cloud SQL (PostgreSQL 16, smallest shared-core tier)"
  if ! g sql instances describe "$DB_INSTANCE" >/dev/null 2>&1; then
    g sql instances create "$DB_INSTANCE" --database-version=POSTGRES_16 --edition=enterprise --tier=db-f1-micro \
      --region "$REGION" --storage-size=10 --storage-auto-increase
  fi
  g sql databases describe "$DB_NAME" --instance "$DB_INSTANCE" >/dev/null 2>&1 || g sql databases create "$DB_NAME" --instance "$DB_INSTANCE"
  if ! g secrets describe DATABASE_URL >/dev/null 2>&1; then
    DB_PASS="$(openssl rand -hex 24)"
    g sql users create "$DB_USER" --instance "$DB_INSTANCE" --password "$DB_PASS" 2>/dev/null || g sql users set-password "$DB_USER" --instance "$DB_INSTANCE" --password "$DB_PASS"
    secret DATABASE_URL "postgresql://${DB_USER}:${DB_PASS}@localhost/${DB_NAME}?host=/cloudsql/${PROJECT_ID}:${REGION}:${DB_INSTANCE}"
  fi

  echo "== 4. Bucket (private, uniform access, public access prevention)"
  g storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 || \
    g storage buckets create "gs://$BUCKET" --location "$REGION" --uniform-bucket-level-access --public-access-prevention

  echo "== 5. Service accounts"
  for sa in kya-api kya-web kya-scheduler; do
    g iam service-accounts describe "${sa}@${PROJECT_ID}.iam.gserviceaccount.com" >/dev/null 2>&1 || g iam service-accounts create "$sa"
  done
  g projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$API_SA" --role roles/cloudsql.client --condition=None >/dev/null
  g projects add-iam-policy-binding "$PROJECT_ID" --member "serviceAccount:$API_SA" --role roles/secretmanager.secretAccessor --condition=None >/dev/null
  g storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$API_SA" --role roles/storage.objectAdmin >/dev/null
  # Signed URLs on Cloud Run are signed through IAM signBlob: the api SA must be able to sign as itself.
  g iam service-accounts add-iam-policy-binding "$API_SA" --member "serviceAccount:$API_SA" --role roles/iam.serviceAccountTokenCreator >/dev/null

  echo "== 6. Secrets"
  g secrets describe JWT_SECRET >/dev/null 2>&1 || secret JWT_SECRET "$(openssl rand -hex 32)"
  # Created once and never rotated: changing it would orphan every Aadhaar login.
  g secrets describe AADHAAR_HASH_KEY >/dev/null 2>&1 || secret AADHAAR_HASH_KEY "$(openssl rand -hex 32)"
  secret ANTHROPIC_API_KEY "$ANTHROPIC_API_KEY"
  secret SEED_OFFICER_PASSWORD "$SEED_OFFICER_PASSWORD"
fi

echo "== 7. Images (Cloud Build)"
cat > /tmp/kya-cloudbuild.yaml <<YAML
steps:
  - name: gcr.io/cloud-builders/docker
    args: ["build", "-f", "apps/api/Dockerfile", "-t", "${AR}/api:${TAG}", "."]
  - name: gcr.io/cloud-builders/docker
    args: ["build", "-f", "apps/web/Dockerfile", "-t", "${AR}/web:${TAG}", "."]
images: ["${AR}/api:${TAG}", "${AR}/web:${TAG}"]
options: { machineType: E2_HIGHCPU_8 }
timeout: 1800s
YAML
g builds submit "$ROOT" --region "$REGION" --config /tmp/kya-cloudbuild.yaml

API_SECRETS="DATABASE_URL=DATABASE_URL:latest,JWT_SECRET=JWT_SECRET:latest,AADHAAR_HASH_KEY=AADHAAR_HASH_KEY:latest,ANTHROPIC_API_KEY=ANTHROPIC_API_KEY:latest,SEED_OFFICER_PASSWORD=SEED_OFFICER_PASSWORD:latest"
SQL="${PROJECT_ID}:${REGION}:${DB_INSTANCE}"
WEB_URL="$(g run services describe kya-web --region "$REGION" --format='value(status.url)' 2>/dev/null || true)"
API_URL_NOW="$(g run services describe kya-api --region "$REGION" --format='value(status.url)' 2>/dev/null || true)"
API_ENV="STORAGE_DRIVER=gcs,GCS_BUCKET=${BUCKET},DEMO_OTP=123456,WEB_ORIGIN=${WEB_URL:-https://example.invalid},SCHEDULER_SA_EMAIL=${SCHED_SA},SCHEDULER_AUDIENCE=${API_URL_NOW:-https://example.invalid},STEP_TARGET_DAYS={\"DOCUMENT_SCRUTINY\":7\,\"SPOT_INSPECTION\":7\,\"PAYMENT_RECOMMENDATION\":3}"

echo "== 8. Migrate and seed (Cloud Run jobs on the api image)"
for job in kya-migrate kya-seed; do
  if [[ $job == kya-migrate ]]; then cmd=(--command npx --args prisma,migrate,deploy); else cmd=(--command node --args dist/seed/seed.js); fi
  g run jobs deploy "$job" --image "${AR}/api:${TAG}" --region "$REGION" --service-account "$API_SA" \
    --set-cloudsql-instances "$SQL" --set-secrets "$API_SECRETS" --set-env-vars "^@^${API_ENV//,/@}" "${cmd[@]}" --task-timeout 600 --max-retries 0 >/dev/null
done
g run jobs execute kya-migrate --region "$REGION" --wait
if [[ "${SKIP_SEED:-0}" != 1 ]]; then g run jobs execute kya-seed --region "$REGION" --wait; fi

echo "== 9. Deploy api"
g run deploy kya-api --image "${AR}/api:${TAG}" --region "$REGION" --service-account "$API_SA" \
  --add-cloudsql-instances "$SQL" --set-secrets "$API_SECRETS" --set-env-vars "^@^${API_ENV//,/@}" \
  --min-instances 0 --max-instances 3 --timeout 120 --memory 1Gi --cpu 1 --no-allow-unauthenticated --port 8080
API_URL="$(g run services describe kya-api --region "$REGION" --format='value(status.url)')"
# The api only accepts calls from the web service account and the scheduler (Cloud Run IAM).
g run services add-iam-policy-binding kya-api --region "$REGION" --member "serviceAccount:$WEB_SA" --role roles/run.invoker >/dev/null
g run services add-iam-policy-binding kya-api --region "$REGION" --member "serviceAccount:$SCHED_SA" --role roles/run.invoker >/dev/null

echo "== 10. Deploy web"
g run deploy kya-web --image "${AR}/web:${TAG}" --region "$REGION" --service-account "$WEB_SA" \
  --set-env-vars "API_URL=${API_URL}/api,API_AUDIENCE=${API_URL},DEMO_OTP=123456" \
  --min-instances 0 --max-instances 3 --memory 512Mi --allow-unauthenticated --port 8080
WEB_URL="$(g run services describe kya-web --region "$REGION" --format='value(status.url)')"

# Now that both URLs exist: WEB_ORIGIN and the scheduler audience on the api, bucket CORS to the web URL.
API_ENV="STORAGE_DRIVER=gcs,GCS_BUCKET=${BUCKET},DEMO_OTP=123456,WEB_ORIGIN=${WEB_URL},SCHEDULER_SA_EMAIL=${SCHED_SA},SCHEDULER_AUDIENCE=${API_URL},STEP_TARGET_DAYS={\"DOCUMENT_SCRUTINY\":7\,\"SPOT_INSPECTION\":7\,\"PAYMENT_RECOMMENDATION\":3}"
g run services update kya-api --region "$REGION" --update-env-vars "^@^${API_ENV//,/@}" >/dev/null
sed "s#__WEB_ORIGIN__#${WEB_URL}#" "$ROOT/infra/cors.json" > /tmp/kya-cors.json
g storage buckets update "gs://$BUCKET" --cors-file=/tmp/kya-cors.json >/dev/null

echo "== 11. Scheduler (hourly deadline job, OIDC as kya-scheduler)"
if g scheduler jobs describe kya-deadlines --location "$REGION" >/dev/null 2>&1; then verb=update; else verb=create; fi
g scheduler jobs "$verb" http kya-deadlines --location "$REGION" --schedule "0 * * * *" --time-zone "Asia/Kolkata" \
  --uri "${API_URL}/api/internal/deadlines" --http-method POST \
  --oidc-service-account-email "$SCHED_SA" --oidc-token-audience "$API_URL" >/dev/null

echo "== 12. Check"
echo "web: $WEB_URL"
echo "api: $API_URL (private; invoked by kya-web and kya-scheduler only)"
curl -sf -o /dev/null -w "web /login → %{http_code}\n" "$WEB_URL/login"
