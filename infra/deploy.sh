#!/usr/bin/env bash
# Deploys Krishi Yantra Anudan to Google Cloud with gcloud only (no CI/CD). Idempotent: safe to re-run.
#
#   PROJECT_ID=my-project ANTHROPIC_API_KEY=sk-ant-... SEED_OFFICER_PASSWORD=... DATABASE_URL=postgresql://... ./infra/deploy.sh
#
# Everything scales to zero when idle:
#   - web and api on Cloud Run with --min-instances 0; migrate and seed are Cloud Run jobs (run once, then stop)
#   - PostgreSQL is external and serverless (Neon free plan; it sleeps after 5 idle minutes). DATABASE_URL is
#     its direct (non-pooled) connection string. It is stored in Secret Manager and never printed.
#   - Cloud Storage bucket and Cloud Scheduler bill nothing while idle.
#
# DATABASE_URL is needed on the first run only (later runs reuse the secret). Every GCP resource and secret is
# prefixed "kya" so the script can share a project with other apps.
# Steps can be skipped with SKIP_INFRA=1 (only rebuild + redeploy) or SKIP_SEED=1.
# CUSTOM_DOMAIN=app.example.com maps that domain to the web service (free Cloud Run domain mapping). The domain must be
# verified for the gcloud account first (gcloud domains verify), and its DNS needs a CNAME to ghs.googlehosted.com.
set -euo pipefail

: "${PROJECT_ID:?set PROJECT_ID}"
REGION="${REGION:-asia-southeast1}" # Singapore: next to the Neon database (aws-ap-southeast-1)
REPO=kya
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
# Adds a version only when the value changed, so re-runs don't pile up billable secret versions.
secret_if_changed() { # name value
  local cur; cur="$(g secrets versions access latest --secret "$1" 2>/dev/null || true)"
  [[ "$cur" == "$2" ]] || secret "$1" "$2"
}

if [[ "${SKIP_INFRA:-0}" != 1 ]]; then
  : "${ANTHROPIC_API_KEY:?set ANTHROPIC_API_KEY}"
  : "${SEED_OFFICER_PASSWORD:?set SEED_OFFICER_PASSWORD}"
  echo "== 1. APIs"
  g services enable run.googleapis.com storage.googleapis.com secretmanager.googleapis.com \
    artifactregistry.googleapis.com cloudbuild.googleapis.com cloudscheduler.googleapis.com iamcredentials.googleapis.com

  echo "== 2. Artifact Registry (keeps the 2 newest images per service)"
  g artifacts repositories describe "$REPO" --location "$REGION" >/dev/null 2>&1 || \
    g artifacts repositories create "$REPO" --repository-format=docker --location "$REGION"
  cat > /tmp/kya-ar-policy.json <<'JSON'
[
  { "name": "keep-2-newest", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 2 } },
  { "name": "delete-rest", "action": { "type": "Delete" }, "condition": { "tagState": "any" } }
]
JSON
  g artifacts repositories set-cleanup-policies "$REPO" --location "$REGION" --policy /tmp/kya-ar-policy.json --no-dry-run >/dev/null

  echo "== 3. Bucket (private, uniform access, public access prevention)"
  g storage buckets describe "gs://$BUCKET" >/dev/null 2>&1 || \
    g storage buckets create "gs://$BUCKET" --location "$REGION" --uniform-bucket-level-access --public-access-prevention

  echo "== 4. Service accounts"
  for sa in kya-api kya-web kya-scheduler; do
    g iam service-accounts describe "${sa}@${PROJECT_ID}.iam.gserviceaccount.com" >/dev/null 2>&1 || g iam service-accounts create "$sa"
  done
  g storage buckets add-iam-policy-binding "gs://$BUCKET" --member "serviceAccount:$API_SA" --role roles/storage.objectAdmin >/dev/null
  # Signed URLs on Cloud Run are signed through IAM signBlob: the api SA must be able to sign as itself.
  g iam service-accounts add-iam-policy-binding "$API_SA" --member "serviceAccount:$API_SA" --role roles/iam.serviceAccountTokenCreator >/dev/null

  echo "== 5. Secrets (read by the api service account only)"
  if [[ -n "${DATABASE_URL:-}" ]]; then secret_if_changed kya-database-url "$DATABASE_URL"
  else g secrets describe kya-database-url >/dev/null 2>&1 || { echo "set DATABASE_URL on the first run" >&2; exit 1; }; fi
  g secrets describe kya-jwt-secret >/dev/null 2>&1 || secret kya-jwt-secret "$(openssl rand -hex 32)"
  # Created once and never rotated: changing it would orphan every Aadhaar login.
  g secrets describe kya-aadhaar-hash-key >/dev/null 2>&1 || secret kya-aadhaar-hash-key "$(openssl rand -hex 32)"
  secret_if_changed kya-anthropic-api-key "$ANTHROPIC_API_KEY"
  secret_if_changed kya-seed-officer-password "$SEED_OFFICER_PASSWORD"
  for s in kya-database-url kya-jwt-secret kya-aadhaar-hash-key kya-anthropic-api-key kya-seed-officer-password; do
    g secrets add-iam-policy-binding "$s" --member "serviceAccount:$API_SA" --role roles/secretmanager.secretAccessor >/dev/null
  done
fi

echo "== 6. Images (Cloud Build)"
cat > /tmp/kya-cloudbuild.yaml <<YAML
steps:
  - name: gcr.io/cloud-builders/docker
    args: ["build", "-f", "apps/api/Dockerfile", "-t", "${AR}/api:${TAG}", "."]
  - name: gcr.io/cloud-builders/docker
    args: ["build", "-f", "apps/web/Dockerfile", "-t", "${AR}/web:${TAG}", "."]
images: ["${AR}/api:${TAG}", "${AR}/web:${TAG}"]
timeout: 1800s
YAML
g builds submit "$ROOT" --region "$REGION" --config /tmp/kya-cloudbuild.yaml

API_SECRETS="DATABASE_URL=kya-database-url:latest,JWT_SECRET=kya-jwt-secret:latest,AADHAAR_HASH_KEY=kya-aadhaar-hash-key:latest,ANTHROPIC_API_KEY=kya-anthropic-api-key:latest,SEED_OFFICER_PASSWORD=kya-seed-officer-password:latest"
WEB_URL="$(g run services describe kya-web --region "$REGION" --format='value(status.url)' 2>/dev/null || true)"
API_URL_NOW="$(g run services describe kya-api --region "$REGION" --format='value(status.url)' 2>/dev/null || true)"
api_env() { # web_url api_url
  echo "STORAGE_DRIVER=gcs|GCS_BUCKET=${BUCKET}|DEMO_OTP=123456|WEB_ORIGIN=${1:-https://example.invalid}|SCHEDULER_SA_EMAIL=${SCHED_SA}|SCHEDULER_AUDIENCE=${2:-https://example.invalid}|STEP_TARGET_DAYS={\"DOCUMENT_SCRUTINY\":7,\"SPOT_INSPECTION\":7,\"PAYMENT_RECOMMENDATION\":3}"
}

echo "== 7. Migrate and seed (Cloud Run jobs on the api image)"
for job in kya-migrate kya-seed; do
  if [[ $job == kya-migrate ]]; then cmd=(--command npx --args prisma,migrate,deploy); else cmd=(--command node --args dist/seed/seed.js); fi
  g run jobs deploy "$job" --image "${AR}/api:${TAG}" --region "$REGION" --service-account "$API_SA" \
    --set-secrets "$API_SECRETS" --set-env-vars "^|^$(api_env "$WEB_URL" "$API_URL_NOW")" "${cmd[@]}" \
    --task-timeout 600 --max-retries 0 >/dev/null
done
g run jobs execute kya-migrate --region "$REGION" --wait
if [[ "${SKIP_SEED:-0}" != 1 ]]; then g run jobs execute kya-seed --region "$REGION" --wait; fi

echo "== 8. Deploy api (private, scales to zero)"
g run deploy kya-api --image "${AR}/api:${TAG}" --region "$REGION" --service-account "$API_SA" \
  --set-secrets "$API_SECRETS" --set-env-vars "^|^$(api_env "$WEB_URL" "$API_URL_NOW")" \
  --min-instances 0 --max-instances 1 --timeout 120 --memory 1Gi --cpu 1 --no-allow-unauthenticated --port 8080
API_URL="$(g run services describe kya-api --region "$REGION" --format='value(status.url)')"
# The api only accepts calls from the web service account and the scheduler (Cloud Run IAM).
g run services add-iam-policy-binding kya-api --region "$REGION" --member "serviceAccount:$WEB_SA" --role roles/run.invoker >/dev/null
g run services add-iam-policy-binding kya-api --region "$REGION" --member "serviceAccount:$SCHED_SA" --role roles/run.invoker >/dev/null

echo "== 9. Deploy web (public, scales to zero)"
g run deploy kya-web --image "${AR}/web:${TAG}" --region "$REGION" --service-account "$WEB_SA" \
  --set-env-vars "API_URL=${API_URL}/api,API_AUDIENCE=${API_URL},DEMO_OTP=123456" \
  --min-instances 0 --max-instances 1 --memory 512Mi --allow-unauthenticated --port 8080
WEB_URL="$(g run services describe kya-web --region "$REGION" --format='value(status.url)')"
ORIGINS="[\"${WEB_URL}\"]"
if [[ -n "${CUSTOM_DOMAIN:-}" ]]; then
  g beta run domain-mappings describe --domain "$CUSTOM_DOMAIN" --region "$REGION" >/dev/null 2>&1 || \
    g beta run domain-mappings create --service kya-web --domain "$CUSTOM_DOMAIN" --region "$REGION" >/dev/null
  ORIGINS="[\"${WEB_URL}\", \"https://${CUSTOM_DOMAIN}\"]"
  WEB_URL="https://${CUSTOM_DOMAIN}"
fi

# Now that both URLs exist: WEB_ORIGIN and the scheduler audience on the api, bucket CORS to the web URLs
# (browsers PUT uploads straight to the bucket from whichever web address they use).
g run services update kya-api --region "$REGION" --update-env-vars "^|^$(api_env "$WEB_URL" "$API_URL")" >/dev/null
sed "s#\\[\"__WEB_ORIGIN__\"\\]#${ORIGINS}#" "$ROOT/infra/cors.json" > /tmp/kya-cors.json
g storage buckets update "gs://$BUCKET" --cors-file=/tmp/kya-cors.json >/dev/null

echo "== 10. Scheduler (deadline job every 6 hours, OIDC as kya-scheduler)"
# Every 6 hours, not hourly: deadlines are counted in days, and each run wakes the database for ~5 minutes.
if g scheduler jobs describe kya-deadlines --location "$REGION" >/dev/null 2>&1; then verb=update; else verb=create; fi
g scheduler jobs "$verb" http kya-deadlines --location "$REGION" --schedule "0 */6 * * *" --time-zone "Asia/Kolkata" \
  --uri "${API_URL}/api/internal/deadlines" --http-method POST \
  --oidc-service-account-email "$SCHED_SA" --oidc-token-audience "$API_URL" >/dev/null

echo "== 11. Check"
echo "web: $WEB_URL"
echo "api: $API_URL (private; invoked by kya-web and kya-scheduler only)"
curl -sf -o /dev/null -w "web /login → %{http_code}\n" "$WEB_URL/login"
