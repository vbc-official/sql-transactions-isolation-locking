<#
.SYNOPSIS
PowerShell runner for standalone skill repository sql-transactions-isolation-locking.
#>
[CmdletBinding()]
param(
    [ValidateSet('Info', 'Checklist', 'Template', 'Validate', 'InstallLocal', 'Playbook')]
    [string]$Mode = 'Info',
    [string]$Path = '',
    [string]$TargetDir = '.agents/skills/sql-transactions-isolation-locking'
)

$ErrorActionPreference = 'Stop'
$SkillId = '055'
$SkillSlug = 'sql-transactions-isolation-locking'
$RepoUrl = 'https://github.com/vbc-official/sql-transactions-isolation-locking.git'

$RequiredInputs = @(
    @{ Field = 'Concurrency Anomaly or Error'; Detail = 'Deadlock graph, serialization failure (40001), or race-condition reproduction.' },
    @{ Field = 'Transaction Boundaries'; Detail = 'Exact SQL statements executed inside BEGIN ... COMMIT.' },
    @{ Field = 'Database Engine & Default Isolation'; Detail = 'PostgreSQL (default READ COMMITTED) or MySQL InnoDB (default REPEATABLE READ).' },
    @{ Field = 'Retry Policy'; Detail = 'Whether the application supports idempotent retries on 40001/40P01.' }
)
$Checklist = @(
    'Concurrency-safe SQL transaction pattern with explicit isolation level and locking clause.',
    'Deterministic lock-ordering rule for multi-row updates.',
    'Application retry handler for SQLSTATE 40001 and 40P01.',
    'Timeout configuration (lock_timeout, idle_in_transaction_session_timeout).'
)

$WorkflowSteps = @(
    @{ Step = 'Classify the Concurrency Anomaly'; Actions = @('Determine whether the bug is a lost update, read-modify-write race, write skew across two rows, or lock-order deadlock.', 'Inspect pg_locks and pg_stat_activity (or InnoDB SHOW ENGINE INNODB STATUS) to identify blocking chains.') },
    @{ Step = 'Choose the Minimal Safe Isolation & Locking Pattern'; Actions = @('Use atomic conditional updates (UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1) when single-row invariants suffice.', 'Use SELECT ... FOR UPDATE (or FOR NO KEY UPDATE in PostgreSQL) when reading rows before computing multi-row state changes.') },
    @{ Step = 'Enforce Deterministic Lock Ordering and Non-Blocking Queues'; Actions = @('Sort target IDs in ascending order before issuing SELECT ... FOR UPDATE across multiple rows (e.g., transfers between two accounts).', 'Use FOR UPDATE SKIP LOCKED for worker job queues and FOR UPDATE NOWAIT when failing fast is preferable to waiting.') },
    @{ Step = 'Upgrade Isolation for Multi-Row Invariants'; Actions = @('Use REPEATABLE READ or SERIALIZABLE when business rules span multiple rows/tables (e.g., ensuring at least one doctor remains on-call).', 'Implement bounded exponential-backoff retry loops for SQLSTATE 40001 (serialization_failure) and 40P01 (deadlock_detected).') },
    @{ Step = 'Eliminate Idle-in-Transaction Bloat'; Actions = @('Set idle_in_transaction_session_timeout (e.g., 10s-30s) to terminate leaked client transactions.', 'Move non-transactional I/O (emails, webhooks, LLM calls) outside the database transaction using the transactional outbox pattern.') }
)
$Rules = @(
    'Deterministic Lock Order: Always lock resource A before B where A.id < B.id to eliminate circular wait.',
    'PostgreSQL Lock Tip: Prefer FOR NO KEY UPDATE over FOR UPDATE when not deleting rows or changing PK/unique keys, so concurrent FK checks are not blocked.',
    'Retry Rule: Every SERIALIZABLE or optimistic-locking transaction must handle SQLSTATE 40001/40P01 with idempotent retries.'
)

switch ($Mode) {
    'Info' {
        [PSCustomObject]@{
            Id = $SkillId
            Slug = $SkillSlug
            Title = 'Transaction Isolation Levels, Deadlocks, and Row-Level Locking'
            Category = 'Database & SQL Engineering'
            RequiredInputs = $RequiredInputs.Count
            ChecklistItems = $Checklist.Count
            CloneCommand = "git clone $RepoUrl $TargetDir"
        } | Format-List
    }
    'Checklist' {
        for ($i = 0; $i -lt $Checklist.Count; $i++) {
            Write-Output ("{0}. [ ] {1}" -f ($i + 1), $Checklist[$i])
        }
    }
    'Playbook' {
        Write-Output "Playbook for $SkillSlug ($SkillId)"
        for ($i = 0; $i -lt $WorkflowSteps.Count; $i++) {
            Write-Output ("{0}. {1}" -f ($i + 1), $WorkflowSteps[$i].Step)
            foreach ($act in $WorkflowSteps[$i].Actions) { Write-Output "   - $act" }
        }
        Write-Output "Rules:"
        foreach ($r in $Rules) { Write-Output "  * $r" }
    }
    'Template' {
        $outPath = if ($Path) { $Path } else { "$SkillSlug-input.json" }
        $tpl = [ordered]@{}
        foreach ($item in $RequiredInputs) { $tpl[$item.Field] = '' }
        $tpl | ConvertTo-Json -Depth 4 | Set-Content -Path $outPath -Encoding UTF8
        Write-Output "Created template at $outPath"
    }
    'Validate' {
        if (-not $Path -or -not (Test-Path $Path)) { throw "Provide an existing JSON file via -Path." }
        $payload = Get-Content -Path $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        $missing = @()
        $present = @()
        foreach ($item in $RequiredInputs) {
            $f = $item.Field
            $val = $payload.$f
            if ($null -eq $val -or [string]::IsNullOrWhiteSpace([string]$val)) { $missing += $f } else { $present += $f }
        }
        [PSCustomObject]@{ Skill = $SkillSlug; Ready = ($missing.Count -eq 0); Present = $present; Missing = $missing } | ConvertTo-Json -Depth 4
        if ($missing.Count -gt 0) { exit 2 }
    }
    'InstallLocal' {
        git clone $RepoUrl $TargetDir
    }
}
