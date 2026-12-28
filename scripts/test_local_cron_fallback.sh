#!/usr/bin/env bash
# The real Worker's scheduled handler against a local database WITHOUT migration
# 0026, which is the state of the live site until the owner applies it.
# Local only: no Cloudflare credentials, no remote database, no email leaves.
set -euo pipefail
cd "$(dirname "$0")/.."
export WRANGLER_SEND_METRICS=false
unset CLOUDFLARE_API_TOKEN CF_API_TOKEN CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_ACCOUNT_ID
temporary="$(mktemp -d "${RUNNER_TEMP:-/tmp}/pcs-cron-fallback.XXXXXX")"
worker_pid=""
cleanup() {
  if [[ -n "$worker_pid" ]]; then kill "$worker_pid" 2>/dev/null || true; wait "$worker_pid" 2>/dev/null || true; fi
  rm -rf -- "$temporary"
}
trap cleanup EXIT
state="$temporary/state"; mkdir -p "$state"
sql() { npx --no-install wrangler d1 execute pcs-commons --local --persist-to "$state" "$@" > "$temporary/sql.log" 2>&1 || { tail -20 "$temporary/sql.log" >&2; exit 1; }; }
run() { curl --silent --show-error --max-time 25 'http://127.0.0.1:8797/cdn-cgi/local/scheduled?format=json' > "$temporary/run.json"; node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]));const o=r?.result?.outcome??r?.outcome;if((o==="ok")!==(process.argv[2]==="ok")||!o){console.error("Unexpected scheduled outcome:",o);process.exit(1)}' "$temporary/run.json" "$1"; }

npx --no-install wrangler d1 migrations apply pcs-commons --local --persist-to "$state" > "$temporary/migrate.log" 2>&1
sql --command "DROP TABLE cron_delivery_attempts"
cat > "$temporary/seed.sql" <<'SQL'
INSERT INTO users(id,email,display_name,password_hash,password_salt,recovery_hash,password_iterations,level,email_verified,is_owner,created_at,updated_at)
VALUES('cron-local-user','cron-fixture@pcs.invalid','SYNTHETIC_PRIVATE_NAME','SYNTHETIC_NOT_A_HASH','SYNTHETIC_NOT_A_SALT','SYNTHETIC_NON_CREDENTIAL',100000,4,1,0,'2020-01-01T00:00:00Z','2020-01-01T00:00:00Z');
INSERT INTO tasks(id,title,summary,claim_mode,expected_hours,created_at,updated_at)
VALUES('cron-local-task','Synthetic Expired Task','No real participant','approval',1,'2020-01-01T00:00:00Z','2020-01-01T00:00:00Z'),
      ('cron-local-waiting','Synthetic Waiting Task','No real participant','approval',1,'2020-01-01T00:00:00Z','2020-01-01T00:00:00Z');
INSERT INTO task_requests(id,task_id,user_id,status,requested_at,decision_due_at,checkpoint_status,checkpoint_due_at,checkpoint_note,reservation_key)
VALUES('cron-local-request','cron-local-task','cron-local-user','approved','2020-01-01T00:00:00Z','2020-01-02T00:00:00Z','pending','2020-01-03T00:00:00Z','','cron-local-task'),
      ('cron-local-pending','cron-local-waiting','cron-local-user','pending','2020-01-01T00:00:00Z','2020-01-02T00:00:00Z','pending',NULL,'',NULL);
SQL
sql --file "$temporary/seed.sql"
printf 'RATE_LIMIT_SALT=%s\n' 'synthetic-local-cron-fallback-not-a-secret' > "$temporary/local.env"
npx --no-install wrangler dev --local --test-scheduled --ip 127.0.0.1 --port 8797 --persist-to "$state" \
  --env-file "$temporary/local.env" --var PUBLIC_ORIGIN:http://127.0.0.1:8797 > "$temporary/worker.log" 2>&1 &
worker_pid=$!
ready=0
for _ in $(seq 1 50); do curl --silent --fail --max-time 2 http://127.0.0.1:8797/api/me > /dev/null && { ready=1; break; }; sleep 1; done
[[ "$ready" -eq 1 ]] || { echo "Local Worker failed readiness" >&2; tail -35 "$temporary/worker.log" >&2; exit 1; }

# A visit to the task list can expire a reservation before the hourly job does. It must send the notice
# directly too: a notice left in the queue would never go out while the outbox table is missing.
sql --command "INSERT INTO tasks(id,title,summary,claim_mode,expected_hours,created_at,updated_at) VALUES('cron-local-visited','Synthetic Visited Task','No real participant','approval',1,'2020-01-01T00:00:00Z','2020-01-01T00:00:00Z'); INSERT INTO task_requests(id,task_id,user_id,status,requested_at,decision_due_at,checkpoint_status,checkpoint_due_at,checkpoint_note,reservation_key) SELECT 'cron-local-visit','cron-local-visited',user_id,'approved',requested_at,decision_due_at,checkpoint_status,checkpoint_due_at,checkpoint_note,'cron-local-visited' FROM task_requests WHERE id='cron-local-request'"
sql --command "CREATE TABLE cron_local_hold AS SELECT * FROM task_requests WHERE id IN ('cron-local-request','cron-local-pending'); DELETE FROM task_requests WHERE id IN ('cron-local-request','cron-local-pending')"
curl --silent --show-error --fail --max-time 25 http://127.0.0.1:8797/api/tasks > "$temporary/tasks.json"
sql --command "CREATE TABLE cron_local_visit_assert (ok INTEGER NOT NULL CHECK(ok=1)); INSERT INTO cron_local_visit_assert(ok) SELECT CASE WHEN
 (SELECT status FROM task_requests WHERE id='cron-local-visit')='expired'
 AND (SELECT COUNT(*) FROM audit_log WHERE action='task_request_expired' AND subject_id='cron-local-visit')=1
 AND (SELECT COUNT(*) FROM notifications WHERE kind='task_expired')=1
 AND (SELECT COUNT(*) FROM notifications WHERE email_state='queued')=0
THEN 1 ELSE 0 END"
echo 'PASS: a page visit expires a reservation and sends its notice directly'
sql --command "DELETE FROM notifications; DELETE FROM task_requests; INSERT INTO task_requests SELECT * FROM cron_local_hold; DROP TABLE cron_local_hold"

run ok
echo 'PASS: the scheduled job succeeds without migration 0026'
# Mail was attempted directly (state disabled: no transport here), not left queued.
sql --command "CREATE TABLE cron_local_assert (ok INTEGER NOT NULL CHECK(ok=1)); INSERT INTO cron_local_assert(ok) SELECT CASE WHEN
 (SELECT status FROM task_requests WHERE id='cron-local-request')='expired'
 AND (SELECT COUNT(*) FROM audit_log WHERE action='task_request_expired' AND subject_id='cron-local-request')=1
 AND (SELECT COUNT(*) FROM notifications WHERE kind='task_expired' AND user_id='cron-local-user')=1
 AND (SELECT COUNT(*) FROM notifications WHERE kind='task_request_overdue_admin:cron-local-pending')=1
 AND (SELECT COUNT(*) FROM notifications WHERE email_state='queued')=0
 AND (SELECT COUNT(*) FROM notifications WHERE kind LIKE 'task_request_%' AND (body LIKE '%SYNTHETIC_PRIVATE_NAME%' OR body LIKE '%cron-fixture@%'))=0
THEN 1 ELSE 0 END"
echo 'PASS: expiry, audit entry and direct notices happened once; nothing is stuck in a queue'
run ok
sql --command "INSERT INTO cron_local_assert(ok) SELECT CASE WHEN (SELECT COUNT(*) FROM notifications)=2 AND (SELECT COUNT(*) FROM audit_log WHERE action='task_request_expired' AND subject_id='cron-local-request')=1 THEN 1 ELSE 0 END"
echo 'PASS: a second run repeats nothing'
# Applying the migration switches the same running code over to the outbox.
sql --file migrations/0026_cron_mail_outbox.sql
sql --command "INSERT INTO task_requests(id,task_id,user_id,status,requested_at,decision_due_at,checkpoint_status,checkpoint_due_at,checkpoint_note,reservation_key) VALUES('cron-local-second','cron-local-task','cron-local-user','approved','2020-01-01T00:00:00Z','2020-01-02T00:00:00Z','pending','2020-01-03T00:00:00Z','','cron-local-task')"
run failure
sql --command "INSERT INTO cron_local_assert(ok) SELECT CASE WHEN (SELECT COUNT(*) FROM cron_delivery_attempts WHERE notification_id='cron-expiry-note:cron-local-second' AND attempt_count=1)=1 AND (SELECT COUNT(*) FROM cron_delivery_attempts)=1 THEN 1 ELSE 0 END"
echo 'PASS: once migration 0026 exists the outbox takes over, retries are recorded, and old notices are not resent'
