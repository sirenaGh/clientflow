import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { api, day, label, Row, stages, User } from "./shared";

export async function allOptions(path: string) {
  let page = 1,
    items: Row[] = [];
  for (;;) {
    const d = await api(path + `?page=${page}`);
    items = items.concat(d.items);
    if (items.length >= d.total) return items;
    page++;
  }
}

export function RecordForm({
  kind,
  record,
  user,
  close,
  saved,
}: {
  kind: string;
  record?: Row;
  user: User;
  close: () => void;
  saved: () => void;
}) {
  const editing = !!record?.id;
  const [values, setValues] = useState<Row>({
    ...record,
    assignedToId:
      record?.assignedToId || (user.role === "SALES" ? user.id : ""),
    contactId: record?.contactId || "",
    expectedCloseDate:
      day(record?.expectedCloseDate) || new Date().toISOString().slice(0, 10),
    dueDate: day(record?.dueDate) || new Date().toISOString().slice(0, 10),
    stage: record?.stage || "NEW",
    value: record?.value || "0",
  });
  const [reps, setReps] = useState<Row[]>([]),
    [companies, setCompanies] = useState<Row[]>([]),
    [contacts, setContacts] = useState<Row[]>([]),
    [opportunities, setOpportunities] = useState<Row[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([
      api("/representatives"),
      allOptions("/companies"),
      kind === "opportunities" ? allOptions("/contacts") : Promise.resolve([]),
      kind === "tasks" ? allOptions("/opportunities") : Promise.resolve([]),
    ])
      .then(([r, c, ct, o]) => {
        setReps(r);
        setCompanies(c);
        setContacts(ct);
        setOpportunities(o);
        setReady(true);
      })
      .catch((e) => setError(e.message));
  }, [kind]);
  const update = (key: string, value: any) =>
    setValues((v) => {
      const next = { ...v, [key]: value };
      if (key === "companyId") {
        next.contactId = "";
        const c = companies.find((c) => c.id === Number(value));
        if (c) next.assignedToId = c.assignedToId;
      }
      if (key === "opportunityId") {
        const o = opportunities.find((o) => o.id === Number(value));
        if (o) next.assignedToId = o.assignedToId;
      }
      return next;
    });
  const field = (
    key: string,
    name: string,
    type = "text",
    required = false,
    maxLength = 160,
  ) => (
    <label key={key}>
      {name}
      {required ? " *" : ""}
      <input
        name={key}
        type={type}
        required={required}
        maxLength={maxLength}
        value={values[key] ?? ""}
        onChange={(e) => update(key, e.target.value)}
        {...(type === "number"
          ? { min: "0", max: "999999999999.99", step: "0.01" }
          : {})}
      />
    </label>
  );
  const select = (
    key: string,
    name: string,
    options: Row[],
    optional = false,
  ) => (
    <label key={key}>
      {name}
      {optional ? "" : " *"}
      <select
        required={!optional}
        aria-label={name}
        value={values[key] ?? ""}
        onChange={(e) => update(key, e.target.value)}
      >
        <option value="">{optional ? "None" : "Select…"}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name || o.title}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Dialog
      title={
        (editing ? "View / edit " : "New ") +
        {
          companies: "company",
          contacts: "contact",
          opportunities: "opportunity",
          tasks: "task",
        }[kind]
      }
      close={close}
    >
      <p className="form-hint">
        Fields marked * are required. Dates use the UTC calendar.
      </p>
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}
      {!ready && <p role="status">Loading available relationships…</p>}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const v = { ...values };
            for (const k of ["assignedToId", "companyId", "opportunityId"])
              if (v[k]) v[k] = Number(v[k]);
            v.contactId = v.contactId ? Number(v.contactId) : null;
            v.completed = !!v.completed;
            v.value = String(v.value);
            await api(
              "/" + kind + (editing ? "/" + record!.id : ""),
              editing ? "PUT" : "POST",
              v,
            );
            saved();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          {kind === "companies" ? (
            <>
              {field("name", "Company name", "text", true)}
              {field("industry", "Industry", "text", false, 120)}
              {field("website", "Website", "url", false, 500)}
              {field("phone", "Phone", "tel", false, 50)}
              {select("assignedToId", "Assigned representative", reps)}
            </>
          ) : kind === "contacts" ? (
            <>
              {field("name", "Contact name", "text", true)}
              {field("jobTitle", "Job title", "text", false, 120)}
              {field("email", "Email", "email", false, 190)}
              {field("phone", "Phone", "tel", false, 50)}
              {select("companyId", "Company", companies)}
            </>
          ) : kind === "opportunities" ? (
            <>
              {field("title", "Opportunity title", "text", true)}
              {select("companyId", "Company", companies)}
              {select(
                "contactId",
                "Contact",
                contacts.filter(
                  (c) => c.companyId === Number(values.companyId),
                ),
                true,
              )}
              {select("assignedToId", "Assigned representative", reps)}
              {field("value", "Estimated value (USD)", "number", true)}
              {field(
                "expectedCloseDate",
                "Expected closing date",
                "date",
                true,
              )}
              <label>
                Stage *
                <select
                  value={values.stage}
                  aria-label="Stage"
                  onChange={(e) => update("stage", e.target.value)}
                >
                  {stages.map((s) => (
                    <option key={s} value={s}>
                      {label(s)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Description
                <textarea
                  maxLength={10000}
                  rows={4}
                  value={values.description || ""}
                  onChange={(e) => update("description", e.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              {field("title", "Task title", "text", true)}
              {select("opportunityId", "Linked opportunity", opportunities)}
              {select("assignedToId", "Assigned representative", reps)}
              {field("dueDate", "Due date", "date", true)}
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!values.completed}
                  onChange={(e) => update("completed", e.target.checked)}
                />
                Completed
              </label>
            </>
          )}
        </div>
        {(kind === "opportunities" || kind === "tasks") && (
          <p className="form-hint">
            The representative must match the linked{" "}
            {kind === "tasks" ? "opportunity" : "company"}.
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !ready}>
            {busy
              ? "Saving…"
              : "Save " +
                {
                  companies: "company",
                  contacts: "contact",
                  opportunities: "opportunity",
                  tasks: "task",
                }[kind]}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
