import fs from "node:fs";
import path from "node:path";

export interface SkillInputSpec {
  field: string;
  detail: string;
}

export interface WorkflowStepSpec {
  stepTitle: string;
  actions: string[];
}

export interface SkillSpecification {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  language: string;
  inputsRequired: SkillInputSpec[];
  workflowSteps: WorkflowStepSpec[];
  rules: string[];
  pitfalls: string[];
  checklist: string[];
}

export interface ValidationSummary {
  slug: string;
  ready: boolean;
  readinessPercent: number;
  presentFields: string[];
  missingFields: string[];
}

export const SKILL_SPEC: SkillSpecification = {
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

export function createInputTemplate(): Record<string, string> {
  const template: Record<string, string> = {};
  for (const item of SKILL_SPEC.inputsRequired) {
    template[item.field] = "";
  }
  return template;
}

export function validateSkillInput(payload: Record<string, unknown>): ValidationSummary {
  const presentFields: string[] = [];
  const missingFields: string[] = [];
  for (const item of SKILL_SPEC.inputsRequired) {
    const raw = payload[item.field];
    const hasValue = raw !== undefined && raw !== null && String(raw).trim().length > 0;
    if (hasValue) presentFields.push(item.field);
    else missingFields.push(item.field);
  }
  const total = SKILL_SPEC.inputsRequired.length;
  const readinessPercent = total > 0 ? Math.round((presentFields.length / total) * 1000) / 10 : 100;
  return { slug: SKILL_SPEC.slug, ready: missingFields.length === 0, readinessPercent, presentFields, missingFields };
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (args.includes("--checklist")) {
    console.log(SKILL_SPEC.checklist.map((item, idx) => `${idx + 1}. [ ] ${item}`).join("\n"));
    return;
  }
  const tplIdx = args.indexOf("--template");
  if (tplIdx !== -1 && args[tplIdx + 1]) {
    const outPath = path.resolve(args[tplIdx + 1]);
    fs.writeFileSync(outPath, JSON.stringify(createInputTemplate(), null, 2) + "\n", "utf8");
    console.log("Wrote template:", outPath);
    return;
  }
  const valIdx = args.indexOf("--validate");
  if (valIdx !== -1 && args[valIdx + 1]) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(args[valIdx + 1]), "utf8")) as Record<string, unknown>;
    const result = validateSkillInput(parsed);
    console.log(JSON.stringify(result, null, 2));
    if (!result.ready) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({
    id: SKILL_SPEC.id,
    slug: SKILL_SPEC.slug,
    title: SKILL_SPEC.title,
    category: SKILL_SPEC.category,
    inputs: SKILL_SPEC.inputsRequired.map((x) => x.field),
  }, null, 2));
}

if (process.argv[1] && process.argv[1].endsWith("skill_runner.ts")) {
  runCli();
}
