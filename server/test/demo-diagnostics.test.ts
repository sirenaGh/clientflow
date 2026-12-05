import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import {
  demoOperations,
  demoProvisioningFailure,
} from "../src/demo-diagnostics.js";
import { HttpError } from "../src/errors.js";
import { provisionDemo } from "../src/demo.js";
import { db } from "../src/db.js";

if (
  process.env.NODE_ENV !== "test" ||
  !new URL(process.env.DATABASE_URL!).pathname.endsWith("_test")
)
  throw new Error("Isolated test environment required");

test("demo diagnostics expose only a static operation and database codes", () => {
  const logs: unknown[][] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  const sensitive = "private-test-canary";
  try {
    for (const operation of demoOperations) {
      const error = demoProvisioningFailure(operation, {
        code: "P2003",
        message: sensitive,
        meta: {
          visitor: sensitive,
          driverAdapterError: {
            cause: {
              originalCode: "1452",
              originalMessage: sensitive,
              sql: sensitive,
            },
          },
        },
        cookies: sensitive,
        connectionString: sensitive,
      });
      assert.equal(error.status, 500);
      assert.ok(!error.message.includes("linked records"));
      assert.deepEqual(logs.at(-1), [
        "Demo provisioning failed",
        {
          operation,
          prismaCode: "P2003",
          mysqlCode: "1452",
          ...(operation === "opportunity.create"
            ? { relation: "unknown" }
            : {}),
        },
      ]);
    }
    demoProvisioningFailure("company.create", {
      code: sensitive,
      meta: { driverAdapterError: { cause: { originalCode: sensitive } } },
    });
    assert.deepEqual(logs.at(-1), [
      "Demo provisioning failed",
      { operation: "company.create", prismaCode: "UNKNOWN" },
    ]);
    assert.ok(!JSON.stringify(logs).includes(sensitive));
  } finally {
    console.error = original;
  }
});

test("relation diagnostics accept only explicit allowlisted constraints and never log source metadata", () => {
  const logs: unknown[][] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  const canary = "private-metadata-canary";
  const message = (constraint: string, table = "Opportunity") =>
    `Cannot add or update a child row: a foreign key constraint fails (\`${canary}\`.\`${table}\`, CONSTRAINT \`${constraint}\` FOREIGN KEY (\`id\`) REFERENCES \`User\` (\`id\`))`;
  const check = (
    originalMessage: unknown,
    relation: string,
    overrides = {},
  ) => {
    const error = demoProvisioningFailure("opportunity.create", {
      code: "P2003",
      message: canary,
      meta: {
        driverAdapterError: {
          cause: {
            kind: "ForeignKeyConstraintViolation",
            originalCode: "1452",
            originalMessage,
            constraint: { fields: ["assignedToId"] },
            sql: canary,
            ...overrides,
          },
        },
      },
    });
    assert.equal(error.status, 500);
    const last = logs.at(-1) as [string, Record<string, unknown>];
    assert.equal(last[1].relation, relation);
    assert.deepEqual(Object.keys(last[1]).sort(), [
      "mysqlCode",
      "operation",
      "prismaCode",
      "relation",
    ]);
  };
  try {
    for (const [name, relation] of [
      ["Opportunity_assignedToId_fkey", "user"],
      ["Opportunity_companyId_assignedToId_fkey", "company_owner"],
      ["Opportunity_contactId_companyId_fkey", "contact_company"],
    ]) {
      check(message(name), relation);
      check(message(name).replaceAll("`", ""), relation);
    }
    check(message("Opportunity_assignedToId_fkey", "opportunity"), "user");
    for (const raw of [
      undefined,
      null,
      42,
      {},
      canary,
      message("Unexpected_fkey"),
      message("Opportunity_assignedToId_fkey_extra"),
      message("Opportunity_assignedToId_fkey_extra").replaceAll("`", ""),
      message("Opportunity_assignedToId_fkey", "Session"),
      "prefix " + message("Opportunity_assignedToId_fkey"),
      message("Opportunity_assignedToId_fkey") + " CONSTRAINT `extra`",
      message("Opportunity_assignedToId_fkey").replaceAll("`", "") +
        " CONSTRAINT extra",
      message("Opportunity_assignedToId_fkey") + "x".repeat(8192),
    ])
      check(raw, "unknown");
    check(message("Opportunity_assignedToId_fkey"), "unknown", {
      originalCode: "1451",
    });
    check(message("Opportunity_assignedToId_fkey"), "unknown", {
      kind: "OtherError",
    });
    // A code/column alone is never enough to choose a relationship.
    check(undefined, "unknown", {
      constraint: { fields: ["contactId", "companyId"] },
    });
    assert.ok(!JSON.stringify(logs).includes(canary));
    assert.ok(!JSON.stringify(logs).includes("CONSTRAINT"));
    assert.ok(!JSON.stringify(logs).includes("_fkey"));
  } finally {
    console.error = original;
  }
});

test("provisioning reports the failing operation after the transaction rejects", async () => {
  const logs: unknown[][] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  let rejected = false;
  const failure = new Prisma.PrismaClientKnownRequestError(
    "private-test-canary",
    { code: "P2003", clientVersion: "test" },
  );
  const store = {
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => {
      try {
        return await work({
          user: { create: async () => ({ id: 1 }) },
          company: {
            create: async () => {
              throw failure;
            },
          },
        });
      } catch (error) {
        rejected = true;
        throw error;
      }
    },
  } as unknown as Pick<typeof db, "$transaction">;
  try {
    await assert.rejects(
      provisionDemo(
        { id: "test-session", csrf: "test-csrf" },
        undefined,
        store,
      ),
      (error) => error instanceof HttpError && error.status === 500,
    );
    assert.equal(rejected, true);
    assert.deepEqual(logs, [
      [
        "Demo provisioning failed",
        { operation: "company.create", prismaCode: "P2003" },
      ],
    ]);
  } finally {
    console.error = original;
    await db.$disconnect();
  }
});

test("real session foreign-key failure rolls back the entire demo and preserves the anonymous session", async () => {
  const previous = await db.session.create({
    data: {
      id: randomBytes(32).toString("hex"),
      csrf: randomBytes(32).toString("hex"),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const counts = () =>
    Promise.all([
      db.user.count(),
      db.company.count(),
      db.contact.count(),
      db.opportunity.count(),
      db.note.count(),
      db.task.count(),
      db.session.count(),
    ]);
  const before = await counts();
  const logs: unknown[][] = [],
    original = console.error;
  console.error = (...args: unknown[]) => {
    logs.push(args);
  };
  const store = {
    $transaction: (
      work: (tx: Prisma.TransactionClient) => Promise<unknown>,
      options: object,
    ) =>
      db.$transaction(
        (tx) =>
          work(
            new Proxy(tx, {
              get(target, key) {
                if (key !== "session") return Reflect.get(target, key);
                return {
                  ...target.session,
                  create: (args: Prisma.SessionCreateArgs) =>
                    target.session.create({
                      ...args,
                      data: {
                        id: args.data.id,
                        csrf: args.data.csrf,
                        expiresAt: args.data.expiresAt,
                        userId: -1,
                      },
                    }),
                };
              },
            }),
          ),
        options,
      ),
  } as unknown as Pick<typeof db, "$transaction">;
  try {
    await assert.rejects(
      provisionDemo(
        {
          id: randomBytes(32).toString("hex"),
          csrf: randomBytes(32).toString("hex"),
        },
        previous.id,
        store,
      ),
      (error) => error instanceof HttpError && error.status === 500,
    );
    assert.deepEqual(await counts(), before);
    assert.ok(await db.session.findUnique({ where: { id: previous.id } }));
    assert.equal(logs.length, 1);
    assert.deepEqual(logs[0], [
      "Demo provisioning failed",
      {
        operation: "authenticated-session.create",
        prismaCode: "P2003",
        mysqlCode: "1452",
      },
    ]);
  } finally {
    console.error = original;
    await db.session.deleteMany({ where: { id: previous.id } });
    await db.$disconnect();
  }
});
