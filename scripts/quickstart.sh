#!/usr/bin/env bash
set -euo pipefail

SKILL_ID="055"
SKILL_SLUG="sql-transactions-isolation-locking"
REPO_URL="https://github.com/vbc-official/sql-transactions-isolation-locking.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

show_help() {
  cat <<EOF
Usage: bash scripts/quickstart.sh [--info | --inputs | --checklist | --template FILE | --validate FILE | --install DIR]
Skill: [${SKILL_ID}] ${SKILL_SLUG}
EOF
}

show_info() {
  printf 'Skill ID: %s\n' "${SKILL_ID}"
  printf 'Slug:     %s\n' "${SKILL_SLUG}"
  printf 'Repo:     %s\n' "${REPO_URL}"
}

show_inputs() {
  printf 'Required inputs for %s:\n' "${SKILL_SLUG}"
  printf '  - %s: %s\n' "Concurrency Anomaly or Error" "Deadlock graph, serialization failure (40001), or race-condition reproduction."
  printf '  - %s: %s\n' "Transaction Boundaries" "Exact SQL statements executed inside BEGIN ... COMMIT."
  printf '  - %s: %s\n' "Database Engine & Default Isolation" "PostgreSQL (default READ COMMITTED) or MySQL InnoDB (default REPEATABLE READ)."
  printf '  - %s: %s\n' "Retry Policy" "Whether the application supports idempotent retries on 40001/40P01."
}

show_checklist() {
  printf 'Verification checklist for %s:\n' "${SKILL_SLUG}"
  printf '%s\n' "1. [ ] Concurrency-safe SQL transaction pattern with explicit isolation level and locking clause."
  printf '%s\n' "2. [ ] Deterministic lock-ordering rule for multi-row updates."
  printf '%s\n' "3. [ ] Application retry handler for SQLSTATE 40001 and 40P01."
  printf '%s\n' "4. [ ] Timeout configuration (lock_timeout, idle_in_transaction_session_timeout)."
}

MODE="${1:---info}"
case "${MODE}" in
  --help|-h) show_help ;;
  --info) show_info ;;
  --inputs) show_inputs ;;
  --checklist) show_checklist ;;
  --template)
    OUT_FILE="${2:-input-template.json}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --template "${OUT_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --template "${OUT_FILE}"; fi
    ;;
  --validate)
    IN_FILE="${2:?Missing input JSON file path}"
    if command -v python >/dev/null 2>&1; then python "${SCRIPT_DIR}/run_skill.py" --validate "${IN_FILE}"; else node "${SCRIPT_DIR}/validate_skill.js" --validate "${IN_FILE}"; fi
    ;;
  --install)
    TARGET_DIR="${2:-.agents/skills/${SKILL_SLUG}}"
    git clone "${REPO_URL}" "${TARGET_DIR}"
    ;;
  *)
    show_help
    exit 1
    ;;
esac
