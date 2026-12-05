# Opportunity provisioning foreign-key investigation

## Status

Follow-up: [the transaction investigation](demo-transaction-investigation.md) reproduces a missing relation label with MySQL's unquoted error format and adds a focused parser correction. Controlled deadline stalls can also produce an FK failure with valid IDs on the local stack. Neither establishes the production cause; the production `task.create / UNKNOWN` remains unreproduced. The already supplied production FK mappings are not queried again.

The supplied production diagnostic identifies `opportunity.create`, Prisma `P2003`, MySQL `1452`. This confirms a missing referenced key during that operation; it does **not** identify which foreign key failed or establish the cause. The production failure remains **unconfirmed locally**. No production access, schema changes, resets, seeds, deployment, or hosting changes were performed.

## Operator-provided metadata and local relation diagnostic

The operator subsequently returned exactly five metadata rows from Aiven. All referenced tables, ordered columns, same-schema flags, and update/delete rules match the three expected foreign keys below. This rules out a difference in those reported mappings, not full schema drift, triggers, connection behavior, or a particular root cause. This workspace did not connect to production.

The locally prepared diagnostic now adds `relation` only to an `opportunity.create` failure. Its only possible values are `user`, `company_owner`, `contact_company`, and `unknown`. Existing operation/error-code fields and the sanitized HTTP 500 response remain unchanged. No queries, parent lookups, provisioning changes, or schema changes were added to the production path.

The installed packages and lockfile agree: Prisma client **7.10.1**, `@prisma/adapter-mariadb` **7.10.1**, MariaDB driver **3.5.4**. Inspection of the adapter's installed error conversion shows that driver `errno` becomes `cause.originalCode`, `sqlMessage` becomes `cause.originalMessage`, and the FK's structured `constraint.fields` is extracted from a single message token. Real MySQL **8.4.13** failures confirmed that the structured field list contains only the **first** child column for composite foreign keys. That list is not used to infer a relationship.

The original driver message retains an explicit named constraint. The diagnostic privately recognizes a bounded, anchored MySQL 1452 FK-message format for `Opportunity` (or Windows-normalized `opportunity`) and matches only the three complete committed constraint names. It requires Prisma P2003, driver 1452 and the FK-violation kind. It emits only a fixed relation label, never the constraint identifier or source message. Missing, malformed, oversized, ambiguous, unfamiliar, differently formatted or unsupported metadata produces `unknown`. There is no assumption that future adapter/server versions preserve this message grammar; `unknown` is an intentional limitation rather than a column-based guess.

Real transaction failures in `demo-relations.test.ts` exercise all four labels: a nonexistent owner (`user` on this tested engine), missing company or valid different owner (`company_owner`), an existing contact belonging to another company (`contact_company`), and an unsupported Session FK inside a substituted test operation (`unknown`). The latter is a real database failure used to test fallback, not an application provisioning scenario. Each attempt verifies all seven model counts are unchanged and its original anonymous session is preserved. Existing late-session-failure coverage still proves rollback after anonymous-session deletion. Unit tests additionally cover misleading column metadata and malformed/ambiguous messages with privacy canaries.

This is a diagnostic update, not a confirmed production fix. A future authorized deployment would be required to observe the failing relation there; no deployment or production database access was performed during the investigation.

## Referenced keys and transaction flow

| Opportunity columns, in order | Referenced key, in order | ID source |
| --- | --- | --- |
| `assignedToId` | `User(id)` | The result of `tx.user.create()` in this attempt. |
| `companyId, assignedToId` | `Company(id, assignedToId)` | `company.id` returned by `tx.company.create()`, plus the same new user's ID used for that insert. |
| `contactId, companyId` | `Contact(id, companyId)` | `contact.id` returned by `tx.contact.create()`, plus the company ID supplied to that insert. |

`server/src/demo.ts` awaits each insert on the interactive transaction's `tx` client. It stores the returned company/contact objects together, then selects a pair with `i % companies.length`. That index selects an array element, not a database ID. User, company, contact, opportunity, note, task and session writes all use that transaction client. Subsequent notes/tasks use the opportunity's returned ID. The exported root client only starts the transaction.

No hard-coded relationship IDs, `MAX(id)` lookup, last-insert lookup on another connection, sequence arithmetic, ordering-dependent query, or seeded reference lookup exists in this path. The hard-coded numbers select fictional display values and dates. Stages are SQL enum values, not lookup-table foreign keys. All three parent relationships are created before the opportunity insert. Cleanup locks an expired demo owner and deletes children before parents; it does not select newly active demo owners.

On the expected schema a valid company/owner pair already implies that its user exists, because `Company.assignedToId` also references `User.id`. A test using a nonexistent owner may violate both opportunity constraints; it cannot identify which MySQL checks first. The tests distinguish a valid *different* user from a missing user and distinguish a contact from another company from a missing contact.

## Local evidence and coverage

The disposable server is MySQL **8.4.13**, with verified database TLS. A new empty database received only the three production migrations. Fictional existing records were then inserted with user/company/contact IDs **101 / 307 / 701**. Three create-demo / expire / cleanup cycles all succeeded on the unchanged provisioning code. Each successful workspace contained its own relationships. This is not a reproduction of the deployed failure.

`server/test/demo-relations.test.ts`, included in the normal backend runner, adds:

- Comparison of the **live** ordered foreign-key columns and referenced columns against the committed migration relationships. Expected table casing follows the server's actual `lower_case_table_names` setting; column order and names remain strict.
- Existing normal records, deliberately separated sequences, and a deleted contact leaving a gap. Three demo attempts span cleanup of the middle attempt while another visitor remains active. Every opportunity's user/company/contact relationships are checked, and normal records remain unchanged.
- Real opportunity insert failures with a missing user, missing company, valid different owner, and a valid contact belonging to a different company. Every case must roll back all seven CRM/session model counts, preserve the original anonymous session, and emit only the fixed operation and error codes.

The initial coverage additions passed with unchanged provisioning logic. The later relation-label diagnostic changes only error classification in logs. There is no verified before/after production fix or failing-before-fix incident regression to claim. The deliberately invalid-reference tests verify rollback and constraints; they are fault injections, not incident reproductions. See `verification.md` for executed checks and initial test-authoring corrections.

The full browser run also exposed a saved-note assertion matching both the editor and persisted article. `client/e2e/workflow.spec.ts` now requires the complete note text inside an article, including after reload. This corrects a test locator defect, not the production demo incident; assertions, timeouts and retries are not relaxed.

## Production metadata query — operator results supplied

An authorized operator can run this **read-only** query against the application's selected database. Share only its metadata result, not the connection string or database-client logs. It returns no row data, record IDs, database names, credentials, raw errors, or SQL bodies.

```sql
SELECT k.CONSTRAINT_NAME, k.ORDINAL_POSITION, k.COLUMN_NAME,
       k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME,
       (k.REFERENCED_TABLE_SCHEMA = k.TABLE_SCHEMA) AS same_schema,
       r.UPDATE_RULE, r.DELETE_RULE
FROM information_schema.KEY_COLUMN_USAGE AS k
JOIN information_schema.REFERENTIAL_CONSTRAINTS AS r
  ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
 AND r.TABLE_NAME = k.TABLE_NAME
 AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
WHERE k.TABLE_SCHEMA = DATABASE()
  AND k.TABLE_NAME = 'Opportunity'
  AND k.REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY k.CONSTRAINT_NAME, k.ORDINAL_POSITION;
```

Expect the five column mappings in the table above, all `same_schema = 1`. Composite column order matters. All delete rules are `RESTRICT`; company/contact update rules are `RESTRICT`, and the direct user update rule is `CASCADE`. Compare all returned rows, including unexpected extra constraints. Migration success describes the migration history; it does not prove these live definitions match it. Do not repair or remove constraints based only on a mismatch: review the actual metadata first.

If the new relation label is `unknown`, a bounded read-only follow-up could inspect **column metadata** (type, auto-increment/default/generated flags) for these four tables and **trigger names/event timing only**, never trigger bodies or row contents. These additional checks have not been executed. The relation diagnostic described above is prepared locally and has not been deployed.

The supplied evidence does not justify production seeding, sequence resets, schema repair, disabling foreign keys, changing hosting plans, or speculative application changes.
