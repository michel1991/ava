#!/usr/bin/env bash
# Starts an empty Supabase on this computer, installs the database as production does, runs stack.mjs, then deletes everything.
#   npm run test:database             KEEP=1 npm run test:database leaves Supabase running afterwards
#
# Who calls it: a developer, by hand, or .github/workflows/database.yml on a pull request. Never "npm test", "npm run build" or a commit.
# Why Docker: Supabase is several programs (PostgreSQL, accounts, API, files, server function). The Supabase CLI runs them in containers.
# Without Docker: run stack.mjs alone against a test installation, for example on Kubernetes, or let GitHub run this on the pull request.
# It only ever talks to the containers it has just started: no address, key or password comes from outside.
# In French, with the usual errors: GUIDE-DEVELOPPEUR.md, "Tester la base de données".
set -euo pipefail
cd "$(dirname "$0")/../.."

export SUPABASE_PROJECT_ID=ava-test               # its own containers and data, apart from any other local Supabase
export SUPABASE_AUTH_ENABLE_SIGNUP=false          # accounts are created by the administrator, as in production
export SUPABASE_API_AUTO_EXPOSE_NEW_TABLES=false  # a table without its "grant" must fail here, as on a new hosted project
export SUPABASE_TELEMETRY_DISABLED=1
supabase() { npx --yes supabase@3.8.0 "$@"; }     # same version as .github/workflows/deploy.yml
sql() { docker exec -i -e PGOPTIONS="-c client_min_messages=warning" "supabase_db_$SUPABASE_PROJECT_ID" psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 "$@"; }
# Runs at the end, whether the test passed, failed or was interrupted. After a failure, shows the log of the server function first.
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then docker logs --tail 40 "supabase_edge_runtime_$SUPABASE_PROJECT_ID" 2>&1 || true; fi
  if [ -z "${KEEP:-}" ]; then supabase stop --no-backup || true; fi
}
trap cleanup EXIT

# 1. Supabase, without the services the application does not use.
supabase start -x realtime,imgproxy,mailpit,postgres-meta,studio,logflare,vector,supavisor >/dev/null

# 2. The database. Same files, same order as deploy/k8s/21-migrate-job.yaml. Twice: every script but schema.sql has to support running again.
sql < supabase/schema.sql
for pass in 1 2; do
  echo "Database scripts, pass $pass"
  sql < supabase/remittances.sql
  for file in supabase/updates/*.sql; do sql --single-transaction < "$file"; done
done

# 3. The first account, which becomes the administrator. These keys and this password only exist in these containers.
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
export SUPABASE_URL="$API_URL" ANON_KEY SERVICE_ROLE_KEY ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=administrateur-de-test
curl -fsS "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "authorization: Bearer $SERVICE_ROLE_KEY" -H 'content-type: application/json' \
  -d "{\"email\":\"$ADMIN_EMAIL\",\"password\":\"$ADMIN_PASSWORD\",\"email_confirm\":true}" -o /dev/null
# 4. The server function takes a few seconds to answer the first time.
curl -fsS --retry 10 --retry-all-errors --retry-delay 2 "$API_URL/functions/v1/api/health"; echo

# 5. The checks themselves.
npm run --silent test:stack
