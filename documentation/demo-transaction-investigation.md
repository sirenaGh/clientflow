# Quoted and unquoted MySQL diagnostic formats

The production visitor-demo failure remains unconfirmed. This change fixes a reproduced diagnostic parser limitation; it does not change provisioning, transaction behavior, timeouts, constraints, hosting settings, or security controls.

## Confirmed parser limitation

With MySQL 8.4.13, the session setting `sql_quote_show_create=0` also removes identifier backticks from foreign-key error messages. The installed MariaDB driver and Prisma adapter still retain the explicit constraint name and P2003/1452 metadata. The previous parser recognized only the quoted format, so the same real FK failure returned `unknown` in unquoted mode. This does not establish the production connection's setting.

The parser now recognizes either verified format, requiring an exact complete allowlisted constraint name, the expected table and error kind/code, one unambiguous constraint clause, and the existing size bound. Missing, unsupported, malformed, oversized or ambiguous information still returns `unknown`. It never logs source messages, SQL, constraint identifiers, record IDs, credentials or visitor data.

The real-MySQL unquoted regression failed before the fix (`unknown` rather than `user`) and passed afterward. The backend tests exercise all four relation labels in both modes, preserving model counts and the original anonymous session. Unit tests reject unquoted prefix matches and additional constraint clauses, retaining existing privacy cases.

## Linux production-image regression

GitHub Actions builds the existing production Dockerfile using `npm ci` and the committed lockfile. Its new `Quoted and unquoted diagnostics in production Linux image` step runs:

```text
node scripts/tls-ci.mjs --production-format
```

The CI MySQL image is pinned to **8.4.13**. The helper starts a separate MySQL 8.4.13 TLS container with an empty `clientflow_tls_test` database and ephemeral masked credentials, then runs the guarded regression inside the built application image. It mounts only the trusted CA into that image and requires CA/hostname verification for the adapter and migrations. The test refuses existing tables, non-loopback hosts, shared URLs or a non-test database name; it applies production migrations without development seeds or resets. It imports the compiled production modules and checks eight genuine FK failures: all four labels in both quoting modes, exact sanitized logs, rollback and anonymous-session preservation. Finally it provisions and cleans up a successful workspace, returning model counts to zero.

The isolated regression uses verified database TLS, including the application account's first cold connection. Existing wrong-CA and wrong-hostname rejection checks remain enabled separately. Production TLS settings are unchanged. No production credentials, hosting connection, customer records or account services are involved.

Early plaintext fixture runs failed during cold account authentication (driver 45044); a cache-dependent bootstrap attempt also failed. The final fixture removes that dependency by using verified TLS. It does not enable public-key retrieval or change application settings. The original CI account helper is restored unchanged.

Actual remote results are recorded in the PR's GitHub Actions checks. Building and running this regression inside Linux containers is distinct from the resource-limit experiments below.

## Remaining uncertainty and scope boundary

The operation marker records the last attempted phase before an await. A transaction-level error can retain `task.create`; the marker is not proof that a task relationship caused it. Uppercase `UNKNOWN` means no recognized top-level Prisma code, while lowercase `unknown` means relation recognition failed.

Earlier native Windows experiments with compiled production modules and MySQL 8.4.13 found: ordinary task delays returned P2028; a controlled 11-second event-loop stall could yield P2003/1452 with valid IDs; combining an opportunity stall with unquoted formatting reproduced the second supplied log shape. All checked failures rolled back and preserved anonymous sessions. Overlapping cleanup and new workspaces succeeded. A forced loss of only the test transaction connection returned P2039/45013, not `UNKNOWN`. These are controlled conditions, not confirmed production causes. No production query was performed or repeated.

Docker is unavailable locally. The Linux container regression is delegated to CI; **CPU/RAM-limited container experiments, the actual deployed image digest/Node patch, external Aiven behavior, and the first production task/UNKNOWN failure remain unverified**. The former broad replay harness is retained privately and is excluded from this focused PR. No proposed timing, category, presence or other additional runtime diagnostics are implemented or included.

See `verification.md` for local commands/results and the separation between historical native experiments and remote container checks.
