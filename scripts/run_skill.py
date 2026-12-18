#!/usr/bin/env python3
"""Python runner and input validator for sql-transactions-isolation-locking."""

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List

SKILL_SPEC: Dict[str, Any] = json.loads(r"""{
  "id": "055",
  "slug": "sql-transactions-isolation-locking",
  "title": "Transaction Isolation Levels, Deadlocks, and Row-Level Locking",
  "description": "Configures SQL transaction isolation levels, prevents race conditions with explicit row locking, and resolves deadlocks in concurrent OLTP workloads.",
  "category": "Database & SQL Engineering",
  "language": "en",
  "nd30Compliant": false,
  "inputsRequired": [
    {
      "field": "Concurrency Anomaly or Error",
      "detail": "Deadlock graph, serialization failure (40001), or race-condition reproduction."
    },
    {
      "field": "Transaction Boundaries",
      "detail": "Exact SQL statements executed inside BEGIN ... COMMIT."
    },
    {
      "field": "Database Engine & Default Isolation",
      "detail": "PostgreSQL (default READ COMMITTED) or MySQL InnoDB (default REPEATABLE READ)."
    },
    {
      "field": "Retry Policy",
      "detail": "Whether the application supports idempotent retries on 40001/40P01."
    }
  ],
  "workflowSteps": [
    {
      "stepTitle": "Classify the Concurrency Anomaly",
      "actions": [
        "Determine whether the bug is a lost update, read-modify-write race, write skew across two rows, or lock-order deadlock.",
        "Inspect pg_locks and pg_stat_activity (or InnoDB SHOW ENGINE INNODB STATUS) to identify blocking chains."
      ]
    },
    {
      "stepTitle": "Choose the Minimal Safe Isolation & Locking Pattern",
      "actions": [
        "Use atomic conditional updates (UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1) when single-row invariants suffice.",
        "Use SELECT ... FOR UPDATE (or FOR NO KEY UPDATE in PostgreSQL) when reading rows before computing multi-row state changes."
      ]
    },
    {
      "stepTitle": "Enforce Deterministic Lock Ordering and Non-Blocking Queues",
      "actions": [
        "Sort target IDs in ascending order before issuing SELECT ... FOR UPDATE across multiple rows (e.g., transfers between two accounts).",
        "Use FOR UPDATE SKIP LOCKED for worker job queues and FOR UPDATE NOWAIT when failing fast is preferable to waiting."
      ]
    },
    {
      "stepTitle": "Upgrade Isolation for Multi-Row Invariants",
      "actions": [
        "Use REPEATABLE READ or SERIALIZABLE when business rules span multiple rows/tables (e.g., ensuring at least one doctor remains on-call).",
        "Implement bounded exponential-backoff retry loops for SQLSTATE 40001 (serialization_failure) and 40P01 (deadlock_detected)."
      ]
    },
    {
      "stepTitle": "Eliminate Idle-in-Transaction Bloat",
      "actions": [
        "Set idle_in_transaction_session_timeout (e.g., 10s-30s) to terminate leaked client transactions.",
        "Move non-transactional I/O (emails, webhooks, LLM calls) outside the database transaction using the transactional outbox pattern."
      ]
    }
  ],
  "rules": [
    "Deterministic Lock Order: Always lock resource A before B where A.id < B.id to eliminate circular wait.",
    "PostgreSQL Lock Tip: Prefer FOR NO KEY UPDATE over FOR UPDATE when not deleting rows or changing PK/unique keys, so concurrent FK checks are not blocked.",
    "Retry Rule: Every SERIALIZABLE or optimistic-locking transaction must handle SQLSTATE 40001/40P01 with idempotent retries."
  ],
  "pitfalls": [
    "Calling external payment or HTTP APIs inside an open SQL transaction, holding row locks for seconds and exhausting connection pools.",
    "Using READ COMMITTED read-then-write in application code without FOR UPDATE or version checks, causing silent lost updates.",
    "Assuming PostgreSQL REPEATABLE READ prevents write skew (only SERIALIZABLE detects predicate read-write conflicts)."
  ],
  "checklist": [
    "Concurrency-safe SQL transaction pattern with explicit isolation level and locking clause.",
    "Deterministic lock-ordering rule for multi-row updates.",
    "Application retry handler for SQLSTATE 40001 and 40P01.",
    "Timeout configuration (lock_timeout, idle_in_transaction_session_timeout)."
  ]
}""")


def build_template() -> Dict[str, str]:
    """Create starter JSON keyed by every required field."""
    return {item["field"]: "" for item in SKILL_SPEC["inputsRequired"]}


def validate_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Validate input JSON against required fields."""
    missing: List[str] = []
    present: List[str] = []
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        val = payload.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(field)
        else:
            present.append(field)
    total = len(SKILL_SPEC["inputsRequired"])
    score = round((len(present) / total) * 100, 1) if total else 100.0
    return {
        "skill": SKILL_SPEC["slug"],
        "ready": len(missing) == 0,
        "readinessPercent": score,
        "presentFields": present,
        "missingFields": missing,
    }


def render_runbook(payload: Dict[str, Any]) -> str:
    """Render structured Markdown runbook from supplied inputs."""
    lines = [
        f"# Runbook: [{SKILL_SPEC['id']}] {SKILL_SPEC['title']}",
        f"- Category: {SKILL_SPEC['category']}",
        "",
        "## Provided Inputs",
    ]
    for item in SKILL_SPEC["inputsRequired"]:
        field = item["field"]
        lines.append(f"- **{field}**: {payload.get(field, '<missing>')}")
    lines.append("")
    lines.append("## Workflow Steps")
    for idx, step in enumerate(SKILL_SPEC["workflowSteps"], start=1):
        lines.append(f"{idx}. **{step['stepTitle']}**")
        for act in step["actions"]:
            lines.append(f"   - {act}")
    lines.append("")
    lines.append("## Checklist")
    for chk in SKILL_SPEC["checklist"]:
        lines.append(f"- [ ] {chk}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=f"Runner for {SKILL_SPEC['slug']}")
    parser.add_argument("--info", action="store_true")
    parser.add_argument("--checklist", action="store_true")
    parser.add_argument("--template", metavar="FILE")
    parser.add_argument("--validate", metavar="FILE")
    parser.add_argument("--runbook", metavar="FILE")
    args = parser.parse_args()

    if args.template:
        out_path = Path(args.template)
        out_path.write_text(json.dumps(build_template(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote starter input template to {out_path}")
        return 0
    if args.validate:
        data = json.loads(Path(args.validate).read_text(encoding="utf-8"))
        report = validate_payload(data)
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0 if report["ready"] else 2
    if args.runbook:
        data = json.loads(Path(args.runbook).read_text(encoding="utf-8"))
        print(render_runbook(data))
        return 0
    if args.checklist:
        for idx, chk in enumerate(SKILL_SPEC["checklist"], start=1):
            print(f"{idx}. [ ] {chk}")
        return 0

    print(json.dumps({
        "id": SKILL_SPEC["id"],
        "slug": SKILL_SPEC["slug"],
        "title": SKILL_SPEC["title"],
        "category": SKILL_SPEC["category"],
        "requiredInputCount": len(SKILL_SPEC["inputsRequired"]),
        "workflowStepCount": len(SKILL_SPEC["workflowSteps"]),
    }, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
