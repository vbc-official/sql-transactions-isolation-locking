#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const SKILL_SPEC = {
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
};

function buildTemplate() {
  const tpl = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    tpl[item.field] = "";
  }
  return tpl;
}

function validateInput(payload) {
  const present = [];
  const missing = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const val = payload[item.field];
    if (val === undefined || val === null || String(val).trim() === "") missing.push(item.field);
    else present.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const score = total > 0 ? Math.round((present.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missing.length === 0, readinessPercent: score, presentFields: present, missingFields: missing };
}

function main() {
  const args = process.argv.slice(2);
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const target = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(target, JSON.stringify(buildTemplate(), null, 2) + "\n", "utf8");
    console.log("Created template:", target);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const result = validateInput(JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")));
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  if (args.includes("--checklist")) {
    SKILL_SPEC.checklist.forEach((item, i) => console.log(`${i + 1}. [ ] ${item}`));
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    requiredFields: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { SKILL_SPEC, buildTemplate, validateInput };
