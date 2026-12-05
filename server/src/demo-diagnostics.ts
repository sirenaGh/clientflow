import { HttpError } from "./errors.js";

export const demoOperations = [
  "transaction.begin",
  "user.create",
  "company.create",
  "contact.create",
  "opportunity.create",
  "note.create",
  "task.create",
  "anonymous-session.delete",
  "authenticated-session.create",
  "transaction.commit",
] as const;
export type DemoOperation = (typeof demoOperations)[number];

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function opportunityRelation(
  source: Record<string, unknown>,
  cause: Record<string, unknown>,
) {
  if (
    source.code !== "P2003" ||
    cause.originalCode !== "1452" ||
    cause.kind !== "ForeignKeyConstraintViolation"
  )
    return "unknown";
  const message = cause.originalMessage;
  // This adapter's structured fields contain only the first FK column. Use
  // the explicit named constraint retained from the driver's sqlMessage;
  // never infer a composite relation from a column or print this message.
  if (typeof message !== "string" || message.length > 8192) return "unknown";
  if ([...message.matchAll(/\bCONSTRAINT\s+/g)].length !== 1) return "unknown";
  // MySQL's sql_quote_show_create session setting also controls FK-error
  // identifier quoting. Both formats must name an exact allowlisted key.
  const match =
    /^Cannot add or update a child row: a foreign key constraint fails \(`[^`]+`\.`(?:Opportunity|opportunity)`, CONSTRAINT `(Opportunity_assignedToId_fkey|Opportunity_companyId_assignedToId_fkey|Opportunity_contactId_companyId_fkey)` FOREIGN KEY \(/.exec(
      message,
    ) ??
    /^Cannot add or update a child row: a foreign key constraint fails \([A-Za-z0-9_$-]+\.(?:Opportunity|opportunity), CONSTRAINT (Opportunity_assignedToId_fkey|Opportunity_companyId_assignedToId_fkey|Opportunity_contactId_companyId_fkey) FOREIGN KEY \(/.exec(
      message,
    );
  switch (match?.[1]) {
    case "Opportunity_assignedToId_fkey":
      return "user";
    case "Opportunity_companyId_assignedToId_fkey":
      return "company_owner";
    case "Opportunity_contactId_companyId_fkey":
      return "contact_company";
    default:
      return "unknown";
  }
}

export function demoProvisioningFailure(
  operation: DemoOperation,
  error: unknown,
) {
  const source = record(error);
  const cause = record(record(record(source.meta).driverAdapterError).cause);
  const originalCode = cause.originalCode;
  // Never log error messages, SQL, arbitrary metadata, record IDs or payloads.
  const diagnostic = {
    operation: demoOperations.includes(operation) ? operation : "unknown",
    prismaCode:
      typeof source.code === "string" && /^P[0-9]{4}$/.test(source.code)
        ? source.code
        : "UNKNOWN",
    ...(typeof originalCode === "string" && /^[0-9]{4,5}$/.test(originalCode)
      ? { mysqlCode: originalCode }
      : {}),
    ...(operation === "opportunity.create"
      ? { relation: opportunityRelation(source, cause) }
      : {}),
  };
  console.error("Demo provisioning failed", diagnostic);
  return new HttpError(
    500,
    "The demo workspace could not be created. Please try again later.",
  );
}
