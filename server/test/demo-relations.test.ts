import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "../src/db.js";
import { cleanupExpiredDemos, provisionDemo } from "../src/demo.js";
import { HttpError } from "../src/errors.js";

const target = new URL(process.env.DATABASE_URL!);
if (
  process.env.NODE_ENV !== "test" ||
  !["localhost", "127.0.0.1"].includes(target.hostname) ||
  !target.pathname.endsWith("_test")
)
  throw new Error("Disposable loopback test database required");
after(() => db.$disconnect());

const session = () => ({
  id: randomBytes(32).toString("hex"),
  csrf: randomBytes(32).toString("hex"),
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

test("live MySQL opportunity constraints match the ordered migration relationships", async () => {
  const version = await db.$queryRaw<
    { version: string }[]
  >`SELECT VERSION() AS version`;
  assert.match(version[0].version, /^8\.4\./);
  const settings = await db.$queryRaw<
    { casing: number }[]
  >`SELECT @@lower_case_table_names AS casing`;
  const tableName = (name: string) =>
    Number(settings[0].casing) === 0 ? name : name.toLowerCase();
  const keys = await db.$queryRaw<
    {
      name: string;
      position: number;
      child: string;
      parent: string;
      columnName: string;
    }[]
  >`SELECT CONSTRAINT_NAME AS name, ORDINAL_POSITION AS position,
      COLUMN_NAME AS child, REFERENCED_TABLE_NAME AS parent,
      REFERENCED_COLUMN_NAME AS columnName
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Opportunity'
      AND REFERENCED_TABLE_NAME IS NOT NULL
    ORDER BY CONSTRAINT_NAME, ORDINAL_POSITION`;
  assert.deepEqual(
    keys.map(({ name, position, child, parent, columnName }) => [
      name,
      Number(position),
      child,
      parent,
      columnName,
    ]),
    [
      [
        "Opportunity_assignedToId_fkey",
        1,
        "assignedToId",
        tableName("User"),
        "id",
      ],
      [
        "Opportunity_companyId_assignedToId_fkey",
        1,
        "companyId",
        tableName("Company"),
        "id",
      ],
      [
        "Opportunity_companyId_assignedToId_fkey",
        2,
        "assignedToId",
        tableName("Company"),
        "assignedToId",
      ],
      [
        "Opportunity_contactId_companyId_fkey",
        1,
        "contactId",
        tableName("Contact"),
        "id",
      ],
      [
        "Opportunity_contactId_companyId_fkey",
        2,
        "companyId",
        tableName("Contact"),
        "companyId",
      ],
    ],
  );
});

test("populated database with divergent ID gaps survives cleanup and repeated provisioning", async () => {
  const maxima = await db.$queryRaw<{ maximum: number | null }[]>`
    SELECT MAX(id) AS maximum FROM User UNION ALL
    SELECT MAX(id) AS maximum FROM Company UNION ALL
    SELECT MAX(id) AS maximum FROM Contact`;
  const base = Math.max(0, ...maxima.map((r) => Number(r.maximum ?? 0)));
  const ids: number[] = [];
  const normal = await db.user.create({
    data: {
      id: base + 101,
      name: "Fictional sequence sentinel",
      email: `${randomUUID()}@example.invalid`,
      passwordHash: "!disabled",
      role: "SALES",
    },
  });
  try {
    const company = await db.company.create({
      data: {
        id: base + 307,
        assignedToId: normal.id,
        name: "Fictional existing company",
        industry: "",
        website: "",
        phone: "",
      },
    });
    const contactData = {
      companyId: company.id,
      name: "Fictional existing contact",
      jobTitle: "",
      email: "",
      phone: "",
    };
    await db.contact.create({ data: { ...contactData, id: base + 701 } });
    const gap = await db.contact.create({
      data: { ...contactData, id: base + 709 },
    });
    await db.contact.delete({ where: { id: gap.id } });
    const normalBefore = await db.user.findUniqueOrThrow({
      where: { id: normal.id },
      include: { companies: { include: { contacts: true } } },
    });
    for (let cycle = 0; cycle < 3; cycle++) {
      const visitor = await provisionDemo(session());
      ids.push(visitor.id);
      const opportunities = await db.opportunity.findMany({
        where: { assignedToId: visitor.id },
        include: { company: true, contact: true },
      });
      assert.equal(opportunities.length, 6);
      for (const opportunity of opportunities) {
        assert.notEqual(opportunity.companyId, opportunity.contactId);
        assert.equal(opportunity.assignedToId, visitor.id);
        assert.equal(opportunity.company.assignedToId, visitor.id);
        assert.equal(opportunity.contact?.companyId, opportunity.companyId);
      }
      // Keep the first visitor active while the next one is cleaned up.
      if (cycle === 1) {
        await db.user.update({
          where: { id: visitor.id },
          data: { demoExpiresAt: new Date(0) },
        });
        assert.equal(await cleanupExpiredDemos(), 1);
        assert.equal(
          await db.user.findUnique({ where: { id: visitor.id } }),
          null,
        );
        assert.equal(
          await db.opportunity.count({ where: { assignedToId: visitor.id } }),
          0,
        );
        assert.equal(
          await db.session.count({ where: { userId: visitor.id } }),
          0,
        );
        assert.equal(
          await db.opportunity.count({ where: { assignedToId: ids[0] } }),
          6,
        );
      }
    }
    assert.deepEqual(
      await db.user.findUniqueOrThrow({
        where: { id: normal.id },
        include: { companies: { include: { contacts: true } } },
      }),
      normalBefore,
    );
  } finally {
    await db.user.updateMany({
      where: { id: { in: ids }, isDemo: true },
      data: { demoExpiresAt: new Date(0) },
    });
    await cleanupExpiredDemos();
    await db.contact.deleteMany({
      where: { company: { assignedToId: normal.id } },
    });
    await db.company.deleteMany({ where: { assignedToId: normal.id } });
    await db.user.delete({ where: { id: normal.id } });
  }
});

async function verifyInvalidReferences(quoteIdentifiers: boolean) {
  const relations = [
    "owner",
    "company-owner",
    "wrong-owner",
    "contact-company",
    "other-table",
  ] as const;
  for (const relation of relations) {
    const previous = await db.session.create({
      data: { ...session(), expiresAt: new Date(Date.now() + 60000) },
    });
    const before = await counts();
    const logs: unknown[][] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      logs.push(args);
    };
    const store = {
      $transaction: (
        work: (tx: Prisma.TransactionClient) => Promise<unknown>,
        options: object,
      ) =>
        db.$transaction(async (tx) => {
          const previous = (
            await tx.$queryRaw<
              { enabled: number }[]
            >`SELECT @@SESSION.sql_quote_show_create AS enabled`
          )[0];
          await tx.$executeRaw`SET SESSION sql_quote_show_create = ${quoteIdentifiers ? 1 : 0}`;
          try {
            return await work(
              new Proxy(tx, {
                get(target, key) {
                  if (key !== "opportunity") return Reflect.get(target, key);
                  return {
                    ...target.opportunity,
                    create: async (args: Prisma.OpportunityCreateArgs) => {
                      if (relation === "other-table") {
                        // A real unsupported FK inside the test hook must not
                        // be mistaken for an Opportunity user relationship.
                        return tx.session.create({
                          data: {
                            ...session(),
                            userId: -1,
                            expiresAt: new Date(Date.now() + 60000),
                          },
                        });
                      }
                      const data =
                        args.data as Prisma.OpportunityUncheckedCreateInput;
                      const otherContact = await tx.contact.findFirstOrThrow({
                        where: {
                          companyId: { not: data.companyId },
                          company: { assignedToId: data.assignedToId },
                        },
                      });
                      const normal = await tx.user.findFirstOrThrow({
                        where: { isDemo: false },
                      });
                      return target.opportunity.create({
                        ...args,
                        data: {
                          ...data,
                          ...(relation === "owner"
                            ? { assignedToId: -1, contactId: null }
                            : relation === "company-owner"
                              ? { companyId: -1, contactId: null }
                              : relation === "wrong-owner"
                                ? { assignedToId: normal.id, contactId: null }
                                : { contactId: otherContact.id }),
                        },
                      });
                    },
                  };
                },
              }),
            );
          } finally {
            await tx.$executeRaw`SET SESSION sql_quote_show_create = ${Number(previous.enabled)}`;
          }
        }, options),
    } as unknown as Pick<typeof db, "$transaction">;
    try {
      await assert.rejects(
        provisionDemo(session(), previous.id, store),
        (e) => e instanceof HttpError && e.status === 500,
      );
      assert.deepEqual(await counts(), before);
      assert.ok(await db.session.findUnique({ where: { id: previous.id } }));
      assert.deepEqual(logs, [
        [
          "Demo provisioning failed",
          {
            operation: "opportunity.create",
            prismaCode: "P2003",
            mysqlCode: "1452",
            relation:
              relation === "owner"
                ? "user"
                : relation === "contact-company"
                  ? "contact_company"
                  : relation === "other-table"
                    ? "unknown"
                    : "company_owner",
          },
        ],
      ]);
    } finally {
      console.error = original;
      await db.session.delete({ where: { id: previous.id } });
    }
  }
}

test("quoted invalid opportunity references roll back without leaking data", () =>
  verifyInvalidReferences(true));
test("unquoted invalid opportunity references retain relation labels and roll back", () =>
  verifyInvalidReferences(false));
