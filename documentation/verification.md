# Focused quoted/unquoted parser publication

The PR contains only the confirmed parser correction, regression tests, CI wiring and relevant documentation. Additional runtime diagnostics and the broad resource-investigation harness are excluded. The production demo root cause remains unconfirmed.

GitHub Actions pins its isolated MySQL service to **8.4.13**, builds the existing production Dockerfile, and runs `node scripts/test-demo-format-container.mjs` **inside that Linux production image**. This new check uses a separate verified-TLS MySQL container and empty database, production migrations with no development seeds/resets, and compiled production modules. It verifies all four relation labels in both quoting modes with genuine FK failures, exact sanitized logging, rollback, anonymous-session preservation and successful provisioning/cleanup. No CI assertions or existing checks were disabled. The PR's Actions runs report the actual remote outcome.

The completed native checks recorded below are distinct from the new container check. Local Docker remains unavailable. CPU/RAM-limited container experiments and the deployed image's exact digest/environment remain unverified; they are not covered by a successful container build or parser regression. No production access, hosting changes or deployment is part of this PR. The previous replay harness is retained privately, outside the committed source; earlier commands below document what was actually executed at that time.

Publication preparation: `npm run lint`, `npm run typecheck`, and `npm run build:production` passed. `node .runtime/mysql84/run-format-production.mjs` ran the new production-module check natively against a newly created empty MySQL 8.4.13 database with verified TLS: **all eight FK cases plus successful provisioning/cleanup passed**, using only production migrations, no development seeds. The first database-creation attempt occurred before the disposable server was ready and failed without changing a database; preparation succeeded after readiness. This native result is not presented as a container result.

Early published CI runs built and inspected the production image successfully but failed before any FK case. The cold plaintext driver probe confirmed RSA-trust error **45044**. A Unix-socket/cache bootstrap attempt did not establish the required loopback path. The final check instead reuses the verified-TLS fixture, with an independent MySQL 8.4.13 container, trusted CA and hostname validation for both the first application connection and migrations. No public-key retrieval is enabled. The original `ci-environment.mjs` is restored unchanged; no authentication-cache priming or CRM records are needed. Prior failed checks remain in history; the latest PR checks establish the corrected outcome without relaxing parser assertions or application security.

# Combined demo failure investigation - 2026-12-05

Scope: investigate the supplied task/UNKNOWN and opportunity/P2003/1452/unknown observations together. No production access, repeated production FK query, reset, seed, push, deployment or transaction-timeout change was performed. The production cause remains unconfirmed. Only the proven quoted/unquoted relation-parser limitation is corrected in the production path.

## Environment and image limitation

`docker version` failed because Docker is not installed. Docker and Podman executable checks were false; `wsl --list --quiet` produced WSL setup help rather than a usable Linux distribution. **Production Docker-image reproduction and container CPU/RAM limits are unverified.** No virtualization software, services or resources were installed. Existing compiled production modules were tested on Windows Node 24.18.0, locked Prisma/client adapter 7.10.1 and MariaDB 3.5.4, using disposable verified-TLS MySQL **8.4.13**. This is explicitly a fallback, not a claimed Linux/Aiven reproduction.

## Actual experiments and regression

| Actual command | Result |
| --- | --- |
| `node .runtime/mysql84/restart.mjs` | Started only the existing disposable loopback MySQL fixture; strict TLS preserved. |
| `node .runtime/mysql84/probe-transaction-hypotheses.mjs` | Baseline succeeded; default quoted FK mapped correctly; unquoted real FK returned `unknown`; async/database task delays returned P2028; a task event-loop stall returned P2003/1452. All failures rolled back and preserved anonymous sessions; cleanup overlap succeeded. |
| `node .runtime/mysql84/probe-unquoted-stall.mjs` | Unchanged code reproduced opportunity/P2003/1452/unknown with an 11-second event-loop stall plus unquoted errors, without supplying invalid relationship IDs. Without unquoted formatting the same stall identified `user`. All-model rollback and anonymous-session preservation passed. |
| `node .runtime/mysql84/run-unquoted-test.mjs` **before** parser fix | **Failed as expected**: a real unquoted MySQL FK error produced `unknown` instead of `user`. |
| Same regression command **after** parser fix | **1 passed, 0 failed**. Real tests exercise every label in unquoted mode, including unsupported-FK fallback. |
| `node .runtime/mysql84/run-transaction-investigation.mjs` | Portable compiled-production harness completed against MySQL 8.4.13 with `--max-old-space-size=128 --stalls`; reported aggregate V8 heap limit **320 MiB**, not a 128 MiB process cap. Baseline succeeded in 894 ms; task async/database delays returned P2028 at ~11.1 s; task/opportunity stalls returned P2003/1452 at ~11.1 s. Corrected parser identified the opportunity relation in both formats. Cleanup overlap completed in 433 ms with all callers fulfilled and baseline/normal records preserved. |
| `node .runtime/mysql84/probe-task-connection-loss.mjs` | Killed only the test transaction's own connection at the task hook; observed P2039 / 45013, not UNKNOWN. Rollback and anonymous-session preservation passed. No production or unrelated connection was touched. |
| `npm run lint`, `npm run typecheck`, `npm run build:production` | Passed after the parser/regression change. Investigation-script lint was also run after its creation. |
| `node .runtime/mysql84/run-relevant.mjs` - backend | **16 passed, 0 failed, 0 skipped**; test-runner duration 116.61 seconds. Includes both real FK quoting modes, all relation labels, privacy rejection cases, rollback/session preservation and existing security/ownership checks. |
| Same serial runner - production | Passed: health, SPA/assets, API errors, Secure cookies, CSRF, shared rate budget and overlapping cleanup. |
| Same serial runner - browser | **8 passed, 0 failed**, zero retries, unchanged timeouts; bootstrap group 2/2 (1.2 minutes), full CRM/demo/regression group 6/6 (6.0 minutes), desktop/mobile. |
| `git diff --check` and `python .runtime/mysql84/audit-working.py` | Passed; eight changed source/documentation files, zero known secret, credential-pattern, prohibited-branding or runtime-artifact matches. |

Artificial local controls wrapping an FK error or deleting only its message demonstrate possible metadata shapes, not naturally reproduced application failures. Whole-error wrapping removed both Prisma/driver codes; message removal retained P2003/1452 and `unknown`. Therefore the production second log's numeric driver code already proves that its nested driver-code path was available. No first-observation `task.create / UNKNOWN` root cause was reproduced.

See [the investigation](demo-transaction-investigation.md) for the confirmed format limitation, focused Linux container check, and remaining uncertainty. No new timing/category/presence fields are added to production logs. The full serial local suite completed successfully. The disposable MySQL instance was stopped with `node .runtime/mysql84/stop.mjs`; private fixtures remain ignored. Remote CI and actual hosting checks were not run. Prior records below are retained as history.

# Allowlisted opportunity relation diagnostic - 2026-12-05

The operator supplied five Aiven FK metadata rows matching the expected User, Company and Contact relationships, including column order and update/delete rules. This verifies those reported mappings, not full schema equivalence or the root cause. No production connection, data/schema change or deployment was performed from this workspace.

## Adapter and driver inspection

Installed versions match `package-lock.json`: Prisma client/adapter **7.10.1**, MariaDB driver **3.5.4**. Source inspection of the installed adapter's `convertDriverError` / `mapDriverError` and `node --import tsx .runtime/mysql84/probe-constraint.mjs` against disposable TLS MySQL **8.4.13** confirmed:

- FK errors expose Prisma P2003, `cause.originalCode = "1452"`, and FK-violation kind.
- `cause.constraint.fields` contains only the first column, including composite constraints. This is not used to choose a relation.
- `cause.originalMessage`, copied from the driver's `sqlMessage`, retains the explicit constraint name. The private probe printed only fixed labels, error codes and allowlisted metadata-shape information, never raw messages or IDs.

The local helper now adds only `relation: user | company_owner | contact_company | unknown` to opportunity-creation failure logs. It privately recognizes the bounded, anchored FK-error format and exact committed constraint name. Other-table constraints, missing metadata, unfamiliar formats, ambiguous messages and oversized values produce `unknown`. The original message and constraint name are never logged, returned or rethrown. Operation/code fields and the sanitized HTTP response remain unchanged. Provisioning, transactions, authentication and hosting configuration are unchanged.

## Executed checks

| Actual command | Result |
| --- | --- |
| `npm run typecheck` | Both workspaces passed. |
| `npm run lint` | Passed. |
| `npm run build:production` | Prisma generation and frontend/server builds passed. |
| `node .runtime/mysql84/run-suite.mjs backend` through `run-relevant.mjs` | **15 passed, 0 failed, 0 skipped**; test-runner duration **63.33 seconds**. Includes real FK failures for all four labels, all-model rollback counts, anonymous-session preservation, late-session rollback, privacy canaries and fail-closed metadata cases. |
| `node .runtime/mysql84/run-suite.mjs production` through the same serial runner | Passed: health, SPA/assets, API errors, Secure cookies, CSRF, shared rate budget and overlapping cleanup. |
| `node .runtime/mysql84/run-suite.mjs browser` through the same serial runner | **8 passed, 0 failed**: bootstrap group 2/2 (29 seconds), CRM/demo/regression group 6/6 (2.6 minutes), desktop/mobile, zero retries. |
| `git diff --check` and `python .runtime/mysql84/audit-working.py` | Passed; eight changed source/documentation files, zero known secrets, credential patterns, prohibited branding or runtime artifacts. |

The real relation cases include missing user (`user` on the tested engine), missing company and valid different owner (`company_owner`), a valid contact from another company (`contact_company`), and an unsupported Session FK deliberately raised inside the test hook (`unknown`). The latter verifies a real unsupported constraint, not a normal provisioning path. The missing-user test can violate both direct/composite constraints; the engine-reported constraint is the evidence, not the intended invalid field. No FK checks were disabled and no production schema was modified.

The full serial `node .runtime/mysql84/run-relevant.mjs` run completed successfully. Existing local test databases were reused without resets or reseeding. Private helpers only supply ignored local fixture credentials. The disposable test server was started with `node .runtime/mysql84/restart.mjs` and verified database TLS, then stopped with `node .runtime/mysql84/stop.mjs`. Browser teardown prints the existing Windows development-server termination message, but both Playwright groups and the serial runner exit zero; no test failed or was retried.

The production root cause and the production message's exact format remain unverified. These are local verification results; publication checks are tracked separately in the pull request's GitHub Actions runs. Actual Aiven/Render diagnostic execution has not been performed. Earlier investigation results below are historical and predate the new log field.

# Opportunity foreign-key investigation - 2026-12-05

The supplied deployed diagnostic is `opportunity.create / P2003 / 1452`. The production cause remains **unconfirmed**. This follow-up adds tests and investigation documentation, not a claimed production fix. No production database or hosting account was accessed. No reset, production seed, push, deployment, migration change, or foreign-key bypass was performed.

See [the relationship trace and proposed read-only metadata query](opportunity-foreign-key-investigation.md). Runtime provisioning, authentication, limits, cleanup, hosting configuration and logging are unchanged.

## Local MySQL reproduction

The existing ignored portable MySQL **8.4.13** fixture runs only on loopback port 3318. Its expired test certificate was renewed, preserving CA/hostname verification. New randomly named databases ending in `_test` were created; no existing database was reset. Ignored helpers load private local credentials without printing them.

- `node .runtime/mysql84/create-review-dbs.mjs`: created a new migrations-only investigation database and a separate full-suite database.
- `node --import tsx .runtime/mysql84/investigate-opportunity.mjs`: deployed all three production migrations without development seeds, then inserted fictional normal records with divergent user/company/contact IDs (101 / 307 / 701). All **three** demo creation / expiry / cleanup cycles succeeded with unchanged provisioning code.
- `node .runtime/mysql84/run-suite.mjs prepare`: applied production migrations and development **test fixtures only to the separate suite database**. No production account credentials were created or used.

## Checks executed

| Actual command | Result |
| --- | --- |
| `npm run typecheck` | Both workspaces passed after correcting the new fault-injection wrapper's input type. |
| `npm run lint` | Passed. |
| `npm run build:production` | Prisma generation and frontend/backend production builds passed. |
| `node .runtime/mysql84/run-suite.mjs backend` | **14 passed, 0 failed, 0 skipped**; final test-runner duration 83.09 seconds. Runs `scripts/integration.mjs`, the `npm test` entry point, with the isolated TLS database. |
| `node .runtime/mysql84/run-suite.mjs production` | Passed: health, SPA/assets, API errors, Secure cookies, CSRF, shared creation budget and overlapping cleanup. Runs the `npm run test:production` entry point. |
| `node .runtime/mysql84/run-suite.mjs browser` after the saved-note locator correction | **8 passed, 0 failed**: bootstrap group 2/2, CRM/demo/regression group 6/6 across desktop/mobile. Full suite, zero retries and unchanged timeouts. |
| `git diff --check` and `python .runtime/mysql84/audit-working.py` | Passed; six changed source/documentation files, zero known secrets, credential patterns, prohibited branding or runtime artifacts. |

The first combined backend, production and browser run used `node .runtime/mysql84/run-relevant.mjs`, which invokes each `run-suite.mjs` mode serially and stops on failure. Backend and production checks passed. The browser run returned **7 passed / 1 failed**: the mobile workflow's partial note-text locator matched both the populated editor textarea and the saved note article. This is a verified test-locator ambiguity, not a demo provisioning error. `client/e2e/workflow.spec.ts` now scopes both note assertions to an article and requires the complete text, including after reload. Runtime behavior, retries and timeouts remain unchanged. The entire browser runner was then rerun with `node .runtime/mysql84/run-suite.mjs browser`.

The three added backend cases check live ordered foreign-key metadata; provisioning with existing normal data, separated ID sequences, a deleted-ID gap, an active visitor and cleanup followed by a new visitor; and complete rollback for four invalid-reference variants. Existing tests still cover CSRF, isolation/direct IDs, expiry, quotas, concurrency-safe ownership, rate limits and safe cleanup. Diagnostic tests assert only the fixed operation plus validated error codes and unchanged anonymous-session preservation. A missing owner can invalidate both the direct user and composite company constraints; the tests do not claim a particular engine constraint-check order.

Initial authoring checks found a TypeScript union mismatch in the test wrapper and **13 passing / 1 failing** backend case because Windows MySQL reports lowercased table names. Both test defects were corrected before the successful full run; the metadata assertion now accounts for the actual `lower_case_table_names` setting without relaxing column names or ordering. Early fixture startup was blocked by an expired certificate, and an initial private helper had an incorrect import path; these were local setup errors, not reproductions of the production FK failure. Restricted-process pipe errors required rerunning commands with normal local process permissions.

No production metadata query has been executed. The new coverage passes against unchanged runtime code, so there is no verified failing-before/passing-after incident regression or confirmed cause to report. Remote CI and real Render/Aiven schema equivalence remain unverified in this local-only task. Historical verification below is retained for context.

# Diagnostic review and login comparison - 2026-11-02

The production demo P2003/409 remains unconfirmed. This change adds diagnostics, not a confirmed production-data fix. No production database was accessed, seeded or reset.

Matched local comparison on Windows MySQL **8.4.13**, verified database TLS, Node 24, the same installed Chromium, serial workers, zero retries and unchanged timeouts:

- `node .runtime/mysql84/run-comparison.mjs main prepare` and `branch prepare`: production migrations plus identical development fixtures in **separate newly created disposable comparison databases**. Main was a clean export of `87a31fe`. Checksums matched the pre-fix client, workflow test, controlled test, Playwright config and Express routes.
- `node .runtime/mysql84/run-comparison.mjs main browser`: original desktop/mobile workflow **2 passed**; controlled bootstrap interleaving **2 failed** (expected incorrect-password 401, received CSRF 403).
- `node .runtime/mysql84/run-comparison.mjs branch browser` before fix: exactly the same **2 passed / 2 expected reproducer failures**, with 403 on both devices. This establishes that the race predates the diagnostics.
- Same branch command after the minimal request-deduplication fix: **4 passed, 0 failed** (1.4 minutes). Existing login assertions and server CSRF protection were unchanged. The new case additionally requires one bootstrap GET, one mutation POST and rejection of a wrong Origin.
- One attempted comparison was aborted before useful results because a local editing command hit a text-encoding error; the file was not changed by that failed command. The valid post-fix result above used the successfully applied UTF-8 patch.

Confirmed cause: the development bootstrap effect could issue duplicate anonymous-session GETs, allowing cookie/token replacement to race with login. The earlier timeout-only result was not reproduced in the matched serial workflow runs; its exact timing/cancellation cause remains unconfirmed. No retry was used to turn a failed assertion green.

Final local checks, run against disposable MySQL 8.4.13 with verified database TLS:

| Command | Actual result |
| --- | --- |
| `npm run lint` | Passed after all source/runner changes. |
| `npm run typecheck` | Both workspaces passed. |
| `npm run build:production` | Prisma generation, frontend and server builds passed. |
| `node .runtime/mysql84/run-suite.mjs backend` | **11 passed, 0 failed, 0 skipped**, runner 41.01 seconds. Includes data-minimized logging and controlled real FK rollback. |
| `node .runtime/mysql84/run-suite.mjs production` | Passed; compiled startup, health/assets/SPA/API, cookies, CSRF, shared budgets and cleanup. |
| `node .runtime/mysql84/run-pristine.mjs` | Passed; another new empty database, production migrations only, no development seeds, desktop/mobile demo/dashboard, isolation, quotas and expiry. |
| `node .runtime/mysql84/run-suite.mjs browser` using `scripts/browser.mjs` (the `npm run test:e2e` entry point) | **8 passed, 0 failed**: bootstrap group 2 passed (1.6 minutes), original workflow group 6 passed (3.2 minutes). Fresh servers per group; zero retries and unchanged assertions/timeouts/limits. |

The first combined eight-case run was **7 passed / 1 failed**: the last correct-password login received 429 after the suite exceeded the development ten-attempt per-IP budget. The two new bootstrap cases added two attempts to an original suite using ten. This was verified from response status and rate-limit headers, without printing cookie/token/credential values. The test runner now isolates the two groups with fresh servers and stops on any failure. No rate limit was raised or disabled. This setup correction is separate from the pre-existing client race.

The private local wrappers only supply generated disposable URLs/CA files; none target production. The verified server diagnostic contains a fixed operation and validated Prisma/MySQL codes only. The real late-session FK test rolls back every workspace record and restores the previous anonymous session. Known-secret/branding/credential scans passed on the reviewed files. Remote results should be read from the actual PR checks for its published commit; no local result is represented as a remote CI pass. No production access, reset, seed or deployment was performed. Historical diagnostic records follow.

---

# Demo startup investigation verification - 2026-11-02

**The deployed 409 was not reproduced.** Production was not contacted or modified. The unchanged baseline and the post-change production build both passed first-visitor testing on separate empty Windows MySQL **8.4.13** databases using all three production migrations and no development seeds. No seed-only reference dependency was established. See [the investigation](demo-provisioning-investigation.md) for the request trace, exact P2003 response origin, diagnostics and remaining uncertainty.

Actual local checks:

- `npm run build:production`: passed before and after instrumentation (Prisma generation, frontend build, Express compilation).
- `npm run typecheck` and `npm run lint`: passed. Initial type errors in the new rollback test were corrected before the final successful checks; no assertions were removed.
- `node .runtime/mysql84/run-pristine.mjs` (baseline): passed against a newly initialized, empty MySQL 8.4.13 database. This private wrapper supplies only local disposable credentials/CA and executes `node scripts/test-demo-pristine.mjs`, equivalent to `npm run test:demo:pristine`. It verifies empty tables before migrations and zero CRM/session/rate records after migrations, then drives real HTTPS browser requests against the production build.
- The first attempt stopped at database connection authentication before any migration or demo request. The disposable server was configured with a generated test CA and mandatory TLS; the adapter and migration kept CA/hostname verification enabled. This fixture issue is distinct from the reported P2003/409. The successful baseline and post-change runs used verified database TLS.
- `node .runtime/mysql84/run-pristine.mjs` (post-change): passed on a **second new empty database**, without resetting or seeding the first. Desktop and mobile visitors received 201 and loaded the dashboard; reload persistence, independent identities, direct-ID read/write rejection, company quota and fixed server-side expiry passed. All application tables were empty before entry. A self-signed local HTTPS proxy is used solely to exercise production Secure cookies and Origin checks; its browser certificate exception does not disable database verification.
- `node .runtime/mysql84/run-suite.mjs prepare`: passed. This private wrapper invokes `scripts/test-database.mjs` with another, separate disposable MySQL 8.4 database. Only this full-suite fixture database received development seeds; the two migrations-only databases did not. No normal development or production database was reset/seeded.
- `node .runtime/mysql84/run-suite.mjs backend`: **11 passed, 0 failed, 0 skipped** (101.39 seconds). Runs the existing integration suite plus three diagnostics tests. Coverage includes login/logout/session security, cross-user CRUD/relationship constraints, real ownership locking, persistence/metrics, demo isolation/expiry/all record quotas, shared public limits, bounded maintenance, diagnostic data minimization, correct operation attribution and real MySQL foreign-key rollback. A controlled invalid session userId produced P2003/MySQL 1452; all workspace inserts rolled back and the anonymous session remained. This deliberate fault is not claimed as the cause of the deployed incident.
- `node .runtime/mysql84/run-suite.mjs production`: passed. Covers compiled startup/migration failure handling, health without sessions, SPA/assets/API behavior, Secure cookie flags, CSRF, public limits and overlapping cleanup.
- `node .runtime/mysql84/run-suite.mjs browser`: **5 passed, 1 failed** on each of two unchanged full-suite runs. First run: mobile incorrect-password login expected an "incorrect" alert but received an invalid-CSRF response. Second run without concurrent production build: desktop incorrect-password login timed out waiting for that alert; the mobile workflow passed. Both runs passed desktop/mobile demo and deletion/pagination/session-recovery cases. No assertions were weakened, retries enabled, or unrelated login code changed. These existing development-server login checks remain a limitation; they are distinct from the reported P2003/409 and from the successful migrations-only production browser regression.
- Final production rebuild, lint and workspace type checks passed. Changed-file audit found no known secrets, credential patterns, runtime artifacts or accidental tool branding across all 12 changed/new project files.

The private runtime wrappers hold generated disposable credentials outside Git and merely select the explicit test URLs. Standard commands and required variables are documented in the investigation. No new GitHub Actions run was executed because nothing was pushed. Future workflow wiring creates a dedicated empty database for the new `test:demo:pristine` check, separate from seeded test fixtures. No migration/schema repair, production seed, push or deployment was performed.

Remaining uncertainty: the actual failing operation/code on the deployed database, its schema/configuration and deployed artifact were not inspected. If the reviewed diagnostics are later deployed with authorization, the safe operation/Prisma/MySQL-code log identifies the next targeted investigation. The local reproduction is Windows MySQL 8.4.13, not an Aiven instance. Mobile tests use Chromium device emulation. Historical verification follows.

---

# Render Free preparation verification - 2026-10-25

This revision prepares one Render Free Docker service and an external Aiven MySQL Free connection. No hosting services, deployment, payment method or paid job was created. Railway JSON configuration and the Docker default command are unchanged.

Local checks actually executed:

- `npm run lint`: passed.
- `npm run typecheck`: passed in both workspaces, including the shared TLS configuration.
- `npm run build:production`: passed (Prisma generation, React production build, Express compilation). `npm run build -w server` also passed after startup-maintenance wiring.
- `npm run test:prepare`: passed against isolated `clientflow_test`; three migrations, none pending. The first attempts failed because the previously configured loopback MySQL was stopped; it was restarted using `npm run setup:local` only after verifying existing data/ready markers. Its data and environment were preserved. No normal database reset or production seeding was performed.
- `npm test`: final run **8 passed, 0 failed, 0 skipped** (43.82 seconds). Existing login/session, authorization/locking, CRUD/persistence/metrics, demo isolation/expiry/quotas and shared-limit tests passed. New cases reject missing CA, insecure/unsupported TLS flags and relative CA paths; ensure invalid URLs do not leak their input; and verify cleanup batch limits, overlap coalescing and preservation of active demos/normal users. An earlier run found an additional expired test demo from the previous week's session; isolated preparation now removes expired demo fixtures before seeding. Assertions were retained.
- `npm run test:production`: passed using `scripts/start-render.mjs`, exercising real migration-before-start and the built server/frontend. It verifies missing trust material prevents startup and output excludes the database URL/session secret; production SPA/assets/API errors, Secure cookie flags, CSRF, persisted public limits, and overlapping compiled cleanup remain covered. In-process maintenance is enabled for this test.
- `node --import tsx scripts/check-test-database.mjs`: local MySQL **8.0.32**.
- `npm run test:e2e`: **6 passed, 0 failed** (3.0 minutes), covering desktop/mobile visitor entry, sample editing, isolation, persistence, exit and expiry; deletion, filtered pagination and session recovery; and normal authenticated relationship/deal workflows.

Account-independent CI adds `npm run test:tls`: an isolated MySQL 8.4 container with a generated test CA/server certificate and mandatory secure transport. It checks an encrypted adapter query, successful strict TLS migration, zero seeded users, and rejection by **both** adapter and migration commands of an untrusted CA and hostname mismatch. Generated keys/credentials stay in ignored ephemeral CI storage and are not uploaded. The fixture uses no hosting account. Docker is unavailable locally, so no local TLS-container result is claimed; the actual PR Actions result is authoritative. Existing MySQL 8.4 integration, Docker-build and browser checks remain enabled.

Unverified without hosting accounts: the actual Aiven Free offering/version, its certificate chain and network allowlist; Render Blueprint acceptance/runtime secret-file mounting; actual HTTPS cookie/proxy behavior; sleep/wake timings and platform usage limits. The local production smoke uses loopback HTTP with explicitly supplied Cookie headers; it does not simulate a real TLS-terminated browser session. Mobile coverage is Chromium device emulation. The Blueprint was inspected against current official documentation, not submitted to Render.

See [Render Free setup](render-free.md) for exact variables, commands, limitations and official references. Historical verification follows.

---

# Railway preparation verification — 2026-10-18

This revision prepares configuration only; no Railway services or deployment were created.

- `npm run db:generate`: passed, Prisma client regenerated for the public rate-budget table.
- `npm run lint`: passed after correcting a new smoke-test lint error.
- `npm run typecheck`: passed for both workspaces.
- `npm run build:production`: passed after rerunning with local child-process permission required by Vite. Builds the real frontend and compiled Express server.
- `npm run test:prepare`: passed against the isolated `clientflow_test` database, including the new third migration. This helper deliberately seeds only that test database; deployment uses `npm run db:migrate` without seeds or resets.
- `npm run test:production`: passed. Starts the compiled server with `NODE_ENV=production` and a fresh test-only secret. Checks database readiness without session creation; index and SPA route; hashed JS asset and cache policy; missing asset 404; unauthenticated JSON API errors and authenticated unknown-API 404; Secure/HttpOnly/SameSite cookie flags; incorrect-origin CSRF rejection; persistent global rate rejection despite forged forwarding headers; two simultaneous compiled cleanup processes exiting successfully, deleting the expired demo and preserving normal users. The initial smoke assertion reused a revoked anonymous session; the test was corrected to obtain a fresh session, retaining the 429 assertion.
- Existing integration cases passed before adding the new concurrency case: 5 passed, no failures or skips. They cover login/logout/session expiry, CSRF, CRM lifecycle and persistence, metrics, cross-user authorization, real ownership locking, demo isolation, fixed expiry, quotas and cleanup.
- Final `npm test`: **6 passed, 0 failed, 0 skipped** (32.39 seconds). The added test sends ten concurrent requests to a three-request MySQL budget, asserts exactly three successes and seven 429 responses, verifies persistence across middleware instances and checks an independent per-session ceiling. Its initial oversized test-only bucket prefix was shortened to fit the documented table key capacity; production bucket names were already within bounds. A sandbox-blocked run could not spawn test workers; the full rerun with process permission passed.
- `node --import tsx scripts/check-test-database.mjs`: passed, reporting local MySQL 8.0.32.
- Final `npm run test:e2e`: **6 passed, 0 failed** (4.6 minutes): desktop and mobile credential-free demo/isolation/persistence/exit/expiry; deletion/filtered pagination/open-app session recovery; normal sign-in/relationship creation/opportunity progression/reload persistence.
- Final lint and workspace type checks passed after the new test was added.

Local MySQL is 8.0.32. MySQL 8.4 migration/integration verification is delegated to the unchanged-version CI service; consult the PR's actual Actions run for its result. CI additionally builds the Docker image and runs the production smoke path. Docker is not installed locally, so no local container build is claimed. Real Railway DNS/private networking, TLS termination, runtime limits and scheduler behavior remain unverified until an explicitly authorized deployment. Browser mobile coverage is Chromium device emulation.

See [Railway setup](railway.md) for exact service commands, variables, operational bounds and post-deployment checks. Historical verification records follow.

---

# Source publication verification

Local pre-publication checks completed on **2026-10-18** (local timezone). GitHub's authenticated API account was verified as **sirenaGh**. The target repository did not exist at inspection; the reviewed source is intended for its new `main` branch. No application deployment is included.

| Command | Result |
| --- | --- |
| `npm run lint` | PASS; repeated after publication-tooling changes. |
| `npm run typecheck` | PASS for frontend, backend and test/configuration sources. |
| `npm run build` | PASS: frontend production build (40.35 seconds) and backend build. |
| `npm run test:prepare` | PASS: both versioned migrations present in the isolated test database; no pending migration; fictional seed completed. |
| `node --import tsx scripts/check-test-database.mjs` | PASS; actual local server **MySQL 8.0.32**. This helper additionally requires **8.4.x** in CI. |
| `npm test` | **5 passed, 0 failed, 0 skipped**, runner **92.937 seconds**. Includes demo isolation/expiry/quotas/cleanup and real ownership-lock contention. |
| `npm run test:e2e` | **6 passed, 0 failed**, runner **4.1 minutes**. Desktop demo 39.8 s, regression 23.0 s, workflow 40.6 s; mobile demo 46.7 s, regression 24.8 s, workflow 26.4 s. |

The local result is separate from [GitHub Actions](https://github.com/sirenaGh/clientflow/actions/workflows/checks.yml). That workflow uses an isolated `mysql:8.4` service, verifies its actual version, and runs migrations, backend integration tests, and both browser profiles. Consult the run and commit for its actual result; a local pass is not a remote result. Only selected fictional-data PNGs are eligible for failure artifacts; raw traces, filled-form error contexts and runtime files are not uploaded.

The staged source and every new commit are inspected before pushing. Actual environment files (including the rotated development password), logs, session/browser state, database dumps, dependencies, build output, caches, private helpers and review ZIPs are excluded. Only placeholder environment examples, migrations, source/tests/documentation and selected fictional-data screenshots are included. Existing archive reports below describe historical local snapshots, not the source being published. No remote history is rewritten and no live-demo URL is configured.

---

# Verification

## Visitor-demo revision: local results

This section records the visitor-demo implementation separately from the historical refinement results below. No push or public deployment was performed. The server-side switch defaults to false; only the ignored local development environment enables it. Tests explicitly enable it only through the isolated test launcher.

| Exact command | Actual result |
| --- | --- |
| `npm run db:generate` | PASS: generated Prisma Client 7.10.1 with the demo marker/expiry fields. |
| `npm run db:migrate` | PASS on local MySQL 8.0.32: additive `202610170002_visitor_demo` migration applied without a reset. Initial sandbox attempt failed with `spawn EPERM`; approved rerun passed. |
| `npm run test:prepare` | PASS: both versioned migrations applied in the isolated `clientflow_test` database, followed by development seeding. |
| `npm test` | Initial run PASS: **5 passed, 0 failed, 0 skipped**, **32.011 seconds**. Final run after strengthened cleanup/disable tests and password rotation: **5 passed, 0 failed, 0 skipped**, **30.502 seconds**. Demo lifecycle 7.356 s, demo switch/CSRF/throttle 0.266 s, existing lifecycle 4.479 s, session security 2.943 s, real ownership contention 5.065 s. |
| `npm run test:e2e` | Final run PASS: **6 passed, 0 failed**, runner **3.3 minutes**. Desktop demo 36.8 s, desktop existing regressions 21.2 s, desktop authenticated workflow 32.9 s; mobile demo 26.3 s, mobile existing regressions 16.8 s, mobile authenticated workflow 26.3 s. No retries. |
| `npm run lint` | PASS. Final repeat passed after all test updates. |
| `npm run typecheck` | PASS. Final repeat passed including the new browser and strengthened backend tests. |
| `npm run build` | PASS after approved rerun: frontend Vite production build (1 minute 38 seconds) and backend TypeScript build. Initial restricted Vite subprocess failed with `spawn EPERM`. |
| `node --import tsx .runtime/rotate-local-password.mjs` | PASS: rotated the affected fictional login in development, test and review databases and the ignored local environment, without printing the replacement. The temporary helper is not a deliverable. |
| `npm run demo:cleanup` | PASS: development database had **0 expired demo workspaces**. Initial restricted TypeScript subprocess failed with `spawn EPERM`; approved rerun succeeded. Repeated successfully and again removed **0**. |
| `npx prettier --write server/src/app.ts server/src/demo.ts server/src/ownership.ts server/src/errors.ts server/src/cleanup-demos.ts server/test/demo.test.ts client/src/main.tsx client/src/styles.css scripts/integration.mjs scripts/test-env.mjs` | PASS. New browser test and strengthened backend test were subsequently formatted with `npx prettier --write client/e2e/demo.spec.ts` and `npx prettier --write server/test/demo.test.ts`. |

### Focused backend cases

`server/test/demo.test.ts` uses real MySQL and two independent signed-cookie agents. The test runner now serializes backend test files so baseline team metrics cannot race unrelated fixture creation. No normal database reset or destructive test command was used.

- **credential-free demo isolation, team exclusion, writable lifecycle, fixed expiry and safe cleanup**: anonymous entry without passwords; distinct user and record IDs; six seeded stages; real authorized summary values; no password hash returned; session/workspace expiry match one hour; HttpOnly/SameSite cookie; disabling the flag blocks existing visitor access; admin/employee/other-visitor direct GET/PUT/DELETE, stage, note and task attempts denied; visitor attacks against team records denied; team metrics/selectors exclude demos; regular password login rejects the demo identity; CSRF failures denied; create/edit company, contact, opportunity, stage, authored note and completed task persist in MySQL; invalid cross-workspace relationships rejected; all five quotas enforced, including two concurrent requests for the last company slot; deliberate session uniqueness failure rolls back provisioning; extended session cannot extend expired workspace; stale actor is rejected inside the write transaction; cleanup removes expired data while preserving an active visitor, a normal identity with an old expiry date, and existing team data; cleanup repeats safely; exit invalidates sessions.
- **demo creation is disabled by default, CSRF protected, and rate limited**: absent flag reports disabled and cannot create a user; invalid Origin/token denied; creation reaches the five-attempt hourly limit.
- Existing lifecycle/security and real ownership-lock regressions also run unchanged; all five backend cases passed in the initial run.

### Focused browser case

`client/e2e/demo.spec.ts`: **visitor demo: no credentials, editable samples, isolation, persistence, exit and expiry**, once on desktop and once on iPhone-sized Chromium. It enters without filling login fields, checks the banner and all six stage samples, creates/edits a company and creates a contact/opportunity/note/task, changes a stage, completes a task, verifies reload persistence, opens a second independent visitor, verifies its search cannot find the first visitor's record, exits that second demo, checks the session is invalidated in MySQL/API, expires the first workspace in MySQL, and returns to the login/demo entry screen without manual reload. Asserts no uncaught page errors. Runtime dashboard screenshots are `test-results/desktop-visitor-demo.png` and `test-results/mobile-visitor-demo.png`; no browser session state is exported. Blank login screenshots are also captured as `test-results/desktop-visitor-demo-login.png` and `test-results/mobile-visitor-demo-login.png`.

Existing opportunity-deletion, pagination, session-recovery and authenticated workflow browser regressions also run. All browser and backend fixtures use the isolated test database. Cleanup of visitor test fixtures uses marked IDs and the production cleanup function against that test database.

### Remaining limits

MySQL **8.4** and remote GitHub Actions remain **unverified**; local migration and test results are from **8.0.32**. No new dependencies were required. Production Secure-cookie delivery, reverse-proxy/shared limiting, public abuse/load tests, external cleanup scheduling, physical mobile devices and non-Chromium browsers were not verified. Demo data is inaccessible at expiry but remains stored until `npm run demo:cleanup` runs. No public hosting was enabled.

An initial full browser run had five passes and one mobile re-login assertion timeout during local concurrent build load. The waiting login assertion now allows 30 seconds, with no retries or automatic mutation replay. A local test password was exposed while reading that failure artifact; the affected fictional development login was rotated in all three private local databases and the ignored environment, and the generated failure directory was removed. No credentials are recorded in this document or included in deliverables.

The prior ZIP, manifest and 15 screenshots below remain historical artifacts; they were not regenerated for this feature request. Current behavior and commands are documented in `visitor-demo.md`. A UTF-8 scan of 43 project text files found no prohibited tool-branding phrases; third-party attribution is preserved. Final successful browser output contains only runtime PNGs and `.last-run.json`, with no retained failure traces. Blank login and demo dashboard screenshots were visually inspected for both profiles.

---

# Earlier refinement verification (historical)

Refinement verified locally on **2026-10-17**. This revision fixes concurrent ownership authorization, opportunity deletion navigation, session recovery, pagination after mutations, and secondary-text readability. The existing design and modules are preserved. No schema change or new product module was introduced. Nothing was pushed or deployed.

## Environment and version coverage

- Windows; Node.js **24.18.0 LTS**, npm **11.16.0**; Chromium **156.0.8078.4**.
- `node --import tsx .runtime/review-database-version.mjs` executed the read-only query `SELECT VERSION() AS version, DATABASE() AS databaseName`: **8.0.32**, **clientflow_test**. The temporary helper and all runtime contents are excluded from the ZIP.
- MySQL is bound to loopback port **3307**. Integration/browser regressions use **clientflow_test**. Screenshots use the separate **clientflow_review_test** database, with fictional fixtures. Normal development data was not reset or used for screenshots.
- `Get-Command docker,podman,mysqld -ErrorAction SilentlyContinue` and `Get-ChildItem 'C:/Program Files/MySQL'` found MySQL 8.0.32 only; Docker, Podman and MySQL 8.4 were unavailable.
- CI declares **mysql:8.4** in `.github/workflows/checks.yml`. **MySQL 8.4 migrations: NOT RUN. MySQL 8.4 integration tests: NOT RUN. Remote GitHub Actions: NOT RUN.** Local 8.0 results do not establish tested 8.4 compatibility.
- Desktop uses Chromium's Desktop Chrome profile; mobile uses iPhone 13 Chromium emulation. Screenshot viewports: 1600x1000 admin, 1440x1000 representative desktop, 390x844 mobile CSS pixels (mobile device scale 3). Physical mobile hardware/Safari were not tested.

## Actual commands and results for this revision

Run from the repository root. These results supersede the earlier handoff's results.

| Command | Actual result |
| --- | --- |
| `npm run test:prepare` | PASS on MySQL 8.0.32: one versioned migration found, no pending changes; isolated database seeded. Initial attempt blocked by sandbox `spawn EPERM`; approved rerun passed. No reset command used. |
| `node scripts/prepare-review.mjs` | PASS: separate review database migration check and fictional seed/fixtures. Initial restricted subprocess failed to provision; approved rerun passed. Existing review fixtures preserved. |
| `npm test` | PASS: **3 passed, 0 failed, 0 skipped**, final runner **69.087 seconds**. Earlier run also passed all three (46.289 seconds). |
| `npm run lint` | PASS, exit 0. |
| `npm run typecheck` | PASS, exit 0, frontend/backend and test/configuration sources. |
| `npm run build` | PASS, exit 0: frontend production build and backend TypeScript build; final Vite build 54.71 seconds. |
| `npm run build -w client` | PASS, exit 0 after the final CSS-only pipeline header adjustment; Vite build 13.89 seconds. Final `npm run lint` also passed after this adjustment. |
| `npm run test:e2e` | PASS, exit 0: **4 passed, 0 failed**, runner **4.5 minutes** including startup/teardown. Desktop regression 28.9 s, desktop workflow 37.5 s, mobile regression 36.5 s, mobile workflow 1.2 minutes (runner-reported). |
| `npx playwright test --config playwright.review.config.ts` | PASS, exit 0: **1 passed**, final scenario **32.2 seconds**, runner **59.0 seconds**; all 15 screenshots refreshed. Earlier capture also passed (39.0 seconds; runner 1.3 minutes), followed by the final header-layout adjustment and recapture. |
| `npx prettier --write server/src/app.ts server/src/ownership.ts server/test/ownership.test.ts client/src/main.tsx client/src/styles.css client/e2e/regressions.spec.ts scripts/integration.mjs` | PASS. Client and regression files were formatted again with `npx prettier --write client/src/main.tsx client/e2e/regressions.spec.ts`. |
| `python scripts/package-review.py` | PASS, exit 0: **67 files**, including **15 screenshots**. Source allowlist, actual-environment secret matching, placeholder checks, PNG metadata inspection, ZIP CRC/path validation, and manifest SHA-256 checks passed before and after compression. Rebuilt after recording these results; the external SHA-256 sidecar identifies the final ZIP. |

Two earlier `npm run test:e2e` attempts each had the two existing workflow cases pass and the two new regressions fail: first an exact-text selector omitted the notification's dismiss button, then checkbox `check()` waited for the old input after session expiry replaced its screen. Corrected the tests to assert the status region and click the expiring control. Those failed attempts are not counted as passes. Raw traces and runtime outputs are excluded because they can contain session information. Browser runs print benign NO_COLOR/FORCE_COLOR warnings. The final browser runner printed an npm lifecycle exit-1 message when stopping its managed Vite process at teardown; all four scenarios and the runner itself exited successfully.

A build attempt failed at Vite's sandboxed `spawn EPERM`; an approved rerun passed, followed by a final build after the last client adjustment. The server build also ran. Dependency installation and database client generation were not repeated; manifests and lockfile were unchanged.

## Backend cases actually executed

Source: `server/test/integration.test.ts` and `server/test/ownership.test.ts`, against real isolated MySQL 8.0.32.

### session security, ownership boundaries, CRM lifecycle, persistence and metrics

**PASS**, 28020.8671 ms. Assertions actually exercised:

1. Unauthenticated company list returns 401.
2. Login missing CSRF returns 403; a bad password with valid CSRF/origin returns 401.
3. Avery, Jordan, and admin sign in successfully with locally supplied passwords.
4. Avery creates a company, contact, opportunity, authored note, and overdue task.
5. Assigning a representative's new company to another representative returns 403.
6. A contact outside the chosen company returns 400. Foreign company for an opportunity, foreign company for a contact, and foreign opportunity for a new task return 404.
7. Three-decimal-place money and an impossible calendar date return 400.
8. For **each of companies, contacts, opportunities, and tasks**, Jordan's direct GET, PUT, and DELETE using Avery's created ID return 404; Jordan's list excludes it; admin's GET succeeds.
9. Jordan's foreign stage change, note creation, and note deletion return 404.
10. Deleting a linked company, linked contact, or opportunity with history returns 409.
11. Proposal Sent persists; note author and current-instant timestamp are checked; decimal 12345.67 survives API readback and a separate Prisma database read.
12. Overdue filter includes the task; completion succeeds; completed filter includes it.
13. Won-value metric is checked against a separate authorized Prisma aggregate. Admin can subsequently move that representative's opportunity to Lost.
14. Own note, task, opportunity, contact, and company delete in dependency order. Pagination page 0 returns 400.
15. Logout succeeds and subsequent company access returns 401.

### signed persistent cookies, session expiry, origin rejection and login throttling

**PASS**, 7092.888 ms. Assertions actually exercised:

1. Sign-in cookie has HttpOnly, SameSite=Lax, and Path=/.
2. Reusing that signed cookie in a fresh request succeeds; tampering returns 401.
3. A write from an untrusted Origin with otherwise valid CSRF returns 403.
4. Expiring the session in MySQL makes subsequent access return 401.
5. Repeated invalid credentials reach 429 within ten attempts; preceding failures return 401.

This targeted suite does not independently verify every summary field, every input boundary, every valid role/CRUD combination, or production Secure-cookie delivery over HTTPS.

### real ownership locks serialize reassignment; former owners cannot edit, delete or reclaim related records

**PASS**, 16408.7847 ms. An admin transaction takes the production ownership guard locks and updates a real company's assignee without committing. A second real MySQL transaction attempts the former representative's production lock with a one-second lock-wait limit. The test requires error **1205**, proving contention without substituted methods or scheduling sleeps. It then releases/commits the transfer and verifies:

1. Former-owner company PUT, reclaim PUT, and DELETE each return 404; the database still contains the new owner.
2. Inherited contact edit/delete and new contact creation return 404; the contact remains unchanged.
3. A real admin API move transfers an opportunity to the other representative's company. Former-owner PUT/reclaim, stage PATCH, DELETE, note POST, note DELETE and detail GET return 404. Stage remains New.
4. A real admin API task move changes opportunity and representative together. Former-owner task PUT/reclaim, completion PATCH, DELETE and creation against the foreign opportunity return 404. The task remains incomplete.
5. All fixture cleanup is by exact IDs in the guarded test database. Existing composite relationship constraints and protected-deletion tests remain active.

See `concurrency.md` for lock scope and tradeoffs. The suite tests this controlled contention and committed-transfer ordering, not every concurrent schedule or production load level.

## Browser cases

`client/e2e/workflow.spec.ts`: **sign in, create a relationship, progress a deal and persist after reload**, once per desktop/mobile profile. Tests failed/successful login; company/contact/opportunity creation; company search/edit/readback; Escape and dialog focus return; delete cancellation; stage changes; authored note/task creation; task completion; Won; reload/readback; logout; Jordan's inability to find Avery's company. Asserts no uncaught page errors or external requests.

`client/e2e/regressions.spec.ts`: **deletion, filtered pagination and open-app session recovery**, once per desktop/mobile profile, using newly inserted fictional fixtures in the isolated test database. Assertions:

1. Delete an opportunity with no notes/tasks through confirmation. Show Pipeline and success, no misleading error, no GET of the deleted detail after deletion, and database row absent.
2. Create eleven searchable companies. Delete the only company on page 2; load ten remaining rows on Page 1 of 1, with no Page 2 of 1.
3. Create eleven upcoming tasks. Complete the only task on filtered page 2; reload Page 1 of 1 with ten rows. Check completion directly in MySQL and after browser reload.
4. Corrupt an outgoing mutation's CSRF header while preserving the real backend response. The API returns 403, the checkbox rolls back, the workspace remains authenticated, and an error is displayed.
5. Expire the current session directly in MySQL while the app is open. A task update returns 401; stale workspace state clears and the sign-in screen explains expiration. Sign in again without manual reload; cookie rotates, only one failed update was sent, and the task was not completed/replayed.
6. Delete the replacement session in MySQL and dispatch window focus; normal session checking returns the app to sign-in without manual reload. Assert no uncaught page errors.

The periodic sixty-second check shares the focus check's implementation; the test triggers focus rather than waiting a minute. Mutation failure is never automatically retried.

## Screenshots and pipeline pagination

`client/review/capture.spec.ts`: **capture fictional admin and representative review screens and verify pipeline pagination**. Screens include blank login, admin dashboard, companies, existing company View/edit dialog, both pipeline pages, opportunity details/notes, all task filters, representative desktop dashboard/pipeline and mobile dashboard/pipeline/details. Traces/video are disabled. All 15 refreshed screenshots were visually inspected. Screenshot pixels contain fictional data and no entered passwords.

The server applies authorization and title search, sorts **all matching stages together** by expected closing date then ID, and returns **ten opportunities per page**. The client divides just those returned cards among six columns. Each column explicitly labels its count **on this page**. It is not ten cards per column, and an empty column does not mean the database has no opportunity in that stage.

- Toolbar matching-record totals cover all authorized search matches on all pages. Search resets page 1.
- Sidebar open counts and dashboard metrics cover all authorized database records independently of the board search/pagination. Open excludes Won/Lost; the matching board total includes them.
- Open/won monetary totals are database aggregates, not sums of visible cards. There is no column money total.
- Horizontal scrolling reveals more columns on the same page. Next/Previous loads different cards.
- Mutations re-fetch totals and clamp an invalid page to the last valid page, then load it. An empty collection uses internal page 1 and shows No records.

Captured fixture evidence is in `screenshots/pagination-evidence.json`:

| Stage | Page 1 cards | Page 2 cards | All matching |
| --- | ---: | ---: | ---: |
| New | 2 | 0 | 2 |
| Contacted | 2 | 0 | 2 |
| Demo Scheduled | 2 | 0 | 2 |
| Proposal Sent | 2 | 1 | 3 |
| Won | 1 | 1 | 2 |
| Lost | 1 | 0 | 1 |
| **All stages** | **10** | **2** | **12** |

The review database's real aggregates are 4 companies, 9 open opportunities, USD 277,050 open value, USD 74,500 won value, and 2 overdue tasks. Avery sees six opportunities, five open, across two companies. These are fixture-backed database values.

## Remaining limitations and package inspection

MySQL 8.4 and remote CI remain unverified. No production HTTPS/Secure-cookie delivery, shared rate limiting, database TLS/backup, load testing, formal contrast/screen-reader audit, non-Chromium browser or physical mobile testing was performed. Ownership guard locks serialize one representative's writes and make admin writes block all representative writes; they do not detect conflicting field edits by authorized editors. Secondary text was enlarged/darkened; screenshots support visual review, not an accessibility certification.

The package uses a source/documentation allowlist and placeholder environment examples. Actual environment files, credentials, session/browser state, database dumps, dependencies, Git metadata, builds, caches and runtime artifacts are excluded. See `archive-inspection.md` and `review-archive-manifest.json` for the completed archive inspection. Required licenses and legitimate attribution are preserved. Source/configuration/documentation were searched with `rg -n -i` for the prohibited branding phrases, then a local UTF-8 scan checked 40 project text files; no matches remained. The final archive is checked again after compression. Nothing was pushed or deployed.
