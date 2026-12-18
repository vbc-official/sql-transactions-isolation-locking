---
name: sql-transactions-isolation-locking
description: >-
  Use when: Experiencing lost updates, double-spending, or phantom reads under concurrent requests. Configures SQL transaction isolation levels, prevents race conditions with explicit row locking, and resolves deadlocks in concurrent OLTP workloads. Produces: Concurrency-safe SQL transaction pattern with explicit isolation level and locking clause. | Kích hoạt khi cần: Mức Cô lập Giao dịch SQL, Deadlocks và Khóa Mức Dòng - Cấu hình mức cô lập giao dịch SQL phù hợp, ngăn chặn race condition bằng khóa mức dòng tường minh và xử lý deadlock trong hệ thống OLTP đồng thời cao..
---

# Transaction Isolation Levels, Deadlocks, and Row-Level Locking (Mức Cô lập Giao dịch SQL, Deadlocks và Khóa Mức Dòng)

> **Language Rule / Quy tắc ngôn ngữ:** Respond in the user's language (English or Vietnamese) or bilingually when requested.
> **Category / Danh mục:** Database & SQL Engineering | **Repository:** `vbc-official/sql-transactions-isolation-locking`
> **VI Summary:** Cấu hình mức cô lập giao dịch SQL phù hợp, ngăn chặn race condition bằng khóa mức dòng tường minh và xử lý deadlock trong hệ thống OLTP đồng thời cao.

## 1. When to Use / Khi nào kích hoạt
- Experiencing lost updates, double-spending, or phantom reads under concurrent requests.
- Investigating database deadlocks (SQLSTATE 40P01) or lock wait timeouts in production logs.
- Designing job queues, inventory reservations, or idempotent state transitions.

## 2. Core Principles & Standards / Nguyên tắc & Tiêu chuẩn
- Understand what each isolation level prevents: READ COMMITTED allows non-repeatable reads; REPEATABLE READ (Snapshot Isolation) prevents them; SERIALIZABLE prevents write skew.
- Keep transactions short and free of external network calls (HTTP, queues, S3) while holding locks.
- Acquire row locks in a deterministic global order (e.g., sorted by primary key ASC) to make deadlocks structurally impossible.

## 3. Required Inputs / Dữ liệu đầu vào
| Input Field | Requirement & Format |
| :--- | :--- |
| **Concurrency Anomaly or Error** | Deadlock graph, serialization failure (40001), or race-condition reproduction. |
| **Transaction Boundaries** | Exact SQL statements executed inside BEGIN ... COMMIT. |
| **Database Engine & Default Isolation** | PostgreSQL (default READ COMMITTED) or MySQL InnoDB (default REPEATABLE READ). |
| **Retry Policy** | Whether the application supports idempotent retries on 40001/40P01. |

## 4. Step-by-Step Workflow / Quy trình thực hiện
### Step 1: Classify the Concurrency Anomaly
  - Determine whether the bug is a lost update, read-modify-write race, write skew across two rows, or lock-order deadlock.
  - Inspect pg_locks and pg_stat_activity (or InnoDB SHOW ENGINE INNODB STATUS) to identify blocking chains.

### Step 2: Choose the Minimal Safe Isolation & Locking Pattern
  - Use atomic conditional updates (UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1) when single-row invariants suffice.
  - Use SELECT ... FOR UPDATE (or FOR NO KEY UPDATE in PostgreSQL) when reading rows before computing multi-row state changes.

### Step 3: Enforce Deterministic Lock Ordering and Non-Blocking Queues
  - Sort target IDs in ascending order before issuing SELECT ... FOR UPDATE across multiple rows (e.g., transfers between two accounts).
  - Use FOR UPDATE SKIP LOCKED for worker job queues and FOR UPDATE NOWAIT when failing fast is preferable to waiting.

### Step 4: Upgrade Isolation for Multi-Row Invariants
  - Use REPEATABLE READ or SERIALIZABLE when business rules span multiple rows/tables (e.g., ensuring at least one doctor remains on-call).
  - Implement bounded exponential-backoff retry loops for SQLSTATE 40001 (serialization_failure) and 40P01 (deadlock_detected).

### Step 5: Eliminate Idle-in-Transaction Bloat
  - Set idle_in_transaction_session_timeout (e.g., 10s-30s) to terminate leaked client transactions.
  - Move non-transactional I/O (emails, webhooks, LLM calls) outside the database transaction using the transactional outbox pattern.

## 5. Rules, Formulas & Guardrails / Quy tắc kiểm soát
- Deterministic Lock Order: Always lock resource A before B where A.id < B.id to eliminate circular wait.
- PostgreSQL Lock Tip: Prefer FOR NO KEY UPDATE over FOR UPDATE when not deleting rows or changing PK/unique keys, so concurrent FK checks are not blocked.
- Retry Rule: Every SERIALIZABLE or optimistic-locking transaction must handle SQLSTATE 40001/40P01 with idempotent retries.

## 6. Common Pitfalls & Verification Checklist / Lỗi thường gặp & Checklist nghiệm thu
### Common Pitfalls to Avoid
- [!] Calling external payment or HTTP APIs inside an open SQL transaction, holding row locks for seconds and exhausting connection pools.
- [!] Using READ COMMITTED read-then-write in application code without FOR UPDATE or version checks, causing silent lost updates.
- [!] Assuming PostgreSQL REPEATABLE READ prevents write skew (only SERIALIZABLE detects predicate read-write conflicts).

### Verification Checklist
- [ ] Concurrency-safe SQL transaction pattern with explicit isolation level and locking clause.
- [ ] Deterministic lock-ordering rule for multi-row updates.
- [ ] Application retry handler for SQLSTATE 40001 and 40P01.
- [ ] Timeout configuration (lock_timeout, idle_in_transaction_session_timeout).
