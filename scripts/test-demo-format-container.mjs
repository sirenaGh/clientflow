import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";

const raw = process.env.DEMO_FORMAT_DATABASE_URL;
let target;
try {
  target = new URL(raw);
} catch {
  throw new Error(
    "DEMO_FORMAT_DATABASE_URL must name a new disposable database",
  );
}
if (
  target.protocol !== "mysql:" ||
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  !/^\/[A-Za-z0-9_]+_test$/.test(target.pathname) ||
  raw === process.env.DATABASE_URL
)
  throw new Error("Refusing a non-loopback, shared or non-test database");
Object.assign(process.env, { DATABASE_URL: raw, NODE_ENV: "production" });
// Test the compiled production modules, not the TypeScript development loader.
const { db } = await import("../server/dist/src/db.js");
const { provisionDemo, cleanupExpiredDemos } =
  await import("../server/dist/src/demo.js");
const models = [
  "user",
  "company",
  "contact",
  "opportunity",
  "note",
  "task",
  "session",
];
const counts = () => Promise.all(models.map((model) => db[model].count()));
const session = () => ({
  id: randomBytes(32).toString("hex"),
  csrf: randomBytes(32).toString("hex"),
});
const labels = ["user", "company_owner", "contact_company", "unknown"];
async function failureCase(quoted, relation) {
  const previous = await db.session.create({
    data: { ...session(), expiresAt: new Date(Date.now() + 60000) },
  });
  const before = await counts(),
    logs = [];
  const original = console.error;
  console.error = (...args) => {
    logs.push(args);
  };
  const store = {
    $transaction: (work, options) =>
      db.$transaction(async (tx) => {
        const setting = (
          await tx.$queryRaw`SELECT @@SESSION.sql_quote_show_create AS enabled`
        )[0];
        await tx.$executeRaw`SET SESSION sql_quote_show_create = ${quoted ? 1 : 0}`;
        try {
          return await work(
            new Proxy(tx, {
              get(target, key) {
                if (key !== "opportunity") return Reflect.get(target, key);
                return {
                  ...target.opportunity,
                  create: async (args) => {
                    if (relation === "unknown")
                      return tx.session.create({
                        data: {
                          ...session(),
                          userId: -1,
                          expiresAt: new Date(Date.now() + 60000),
                        },
                      });
                    const changes =
                      relation === "user"
                        ? { assignedToId: -1, contactId: null }
                        : relation === "company_owner"
                          ? { companyId: -1, contactId: null }
                          : {
                              contactId: (
                                await tx.contact.findFirstOrThrow({
                                  where: {
                                    companyId: { not: args.data.companyId },
                                    company: {
                                      assignedToId: args.data.assignedToId,
                                    },
                                  },
                                })
                              ).id,
                            };
                    return target.opportunity.create({
                      ...args,
                      data: { ...args.data, ...changes },
                    });
                  },
                };
              },
            }),
          );
        } finally {
          await tx.$executeRaw`SET SESSION sql_quote_show_create = ${Number(setting.enabled)}`;
        }
      }, options),
  };
  try {
    await assert.rejects(
      provisionDemo(session(), previous.id, store),
      (error) =>
        error.status === 500 &&
        error.message ===
          "The demo workspace could not be created. Please try again later.",
    );
    assert.deepEqual(
      await counts(),
      before,
      "Every failed attempt must roll back all model counts",
    );
    assert.ok(
      await db.session.findUnique({ where: { id: previous.id } }),
      "Anonymous session must survive",
    );
    const expected = [
      [
        "Demo provisioning failed",
        {
          operation: "opportunity.create",
          prismaCode: "P2003",
          mysqlCode: "1452",
          relation,
        },
      ],
    ];
    // Compare privately; an unexpected log payload must never be printed by an assertion.
    assert.ok(
      isDeepStrictEqual(logs, expected),
      "Only the exact sanitized diagnostic is allowed",
    );
  } finally {
    console.error = original;
    await db.session.deleteMany({ where: { id: previous.id, userId: null } });
  }
}
try {
  const version = (await db.$queryRaw`SELECT VERSION() AS version`)[0].version;
  assert.match(version, /^8\.4\.13(?:\D|$)/, "MySQL 8.4.13 is required");
  const tables =
    await db.$queryRaw`SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()`;
  assert.equal(
    tables.length,
    0,
    "Refusing an existing database; this check never resets or seeds",
  );
  const migration = spawnSync(
    process.execPath,
    ["scripts/migrate-production.mjs"],
    { env: process.env, encoding: "utf8", timeout: 130000 },
  );
  assert.equal(
    migration.status,
    0,
    "Production migrations must pass on the empty test database",
  );
  assert.ok((await counts()).every((count) => count === 0));
  for (const quoted of [true, false])
    for (const relation of labels) {
      await failureCase(quoted, relation);
      console.log(
        `Production module regression passed: ${quoted ? "quoted" : "unquoted"} / ${relation}; rollback and anonymous session preserved.`,
      );
    }
  const visitor = await provisionDemo(session());
  assert.equal(
    await db.opportunity.count({ where: { assignedToId: visitor.id } }),
    6,
  );
  await db.user.update({
    where: { id: visitor.id },
    data: { demoExpiresAt: new Date(0) },
  });
  assert.equal(await cleanupExpiredDemos(), 1);
  assert.ok((await counts()).every((count) => count === 0));
  console.log(
    `Production module regression complete: MySQL 8.4.13; ${process.platform === "linux" ? "Linux" : "native host"}; 8 FK cases and successful provisioning/cleanup; no development seeds.`,
  );
} catch {
  console.error(
    "Production module format regression failed; raw errors and payloads suppressed.",
  );
  process.exitCode = 1;
} finally {
  try {
    await db.$disconnect();
  } catch {
    console.error(
      "Production module regression disconnect failed; raw error suppressed.",
    );
    process.exitCode = 1;
  }
}
