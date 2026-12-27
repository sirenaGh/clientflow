import { Plus } from "lucide-react";
import { useState } from "react";
import { day, label, money, Row, stages } from "./shared";
import { TaskCheckbox } from "./TaskCheckbox";

export function OpportunityDetail({
  detail: d,
  onBack,
  onEdit,
  onTask,
  onDelete,
  mutate,
  removeNote,
}: {
  detail: Row;
  onBack: () => void;
  onEdit: () => void;
  onTask: () => void;
  onDelete: () => void;
  mutate: (p: string, m: string, b?: unknown) => Promise<boolean>;
  removeNote: (n: Row) => void;
}) {
  const [note, setNote] = useState(""),
    [saving, setSaving] = useState(false);
  return (
    <>
      <div className="detail-toolbar">
        <button onClick={onBack}>← Back</button>
        <button
          onClick={(e) => {
            e.currentTarget.focus();
            onEdit();
          }}
        >
          Edit opportunity
        </button>
        <button
          className="danger-link"
          onClick={(e) => {
            e.currentTarget.focus();
            onDelete();
          }}
        >
          Delete
        </button>
      </div>
      <div className="detail-grid">
        <section className="panel">
          <div className="detail-summary">
            <strong>{money(d.value)}</strong>
            <span className="badge">{label(d.stage)}</span>
          </div>
          <label>
            Pipeline stage
            <select
              value={d.stage}
              onChange={(e) =>
                mutate("/opportunities/" + d.id + "/stage", "PATCH", {
                  stage: e.target.value,
                })
              }
            >
              {stages.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </label>
          <dl>
            <dt>Company</dt>
            <dd>{d.company.name}</dd>
            <dt>Contact</dt>
            <dd>{d.contact?.name || "Not linked"}</dd>
            <dt>Representative</dt>
            <dd>{d.assignedTo.name}</dd>
            <dt>Expected close (UTC)</dt>
            <dd>{day(d.expectedCloseDate)}</dd>
          </dl>
          <h3>Description</h3>
          <p className="preserve">{d.description || "No description yet."}</p>
        </section>
        <div>
          <section className="panel">
            <div className="section-head">
              <h2>Follow-up tasks</h2>
              <button
                onClick={(e) => {
                  e.currentTarget.focus();
                  onTask();
                }}
              >
                <Plus size={16} />
                Add task
              </button>
            </div>
            {!d.tasks.length && <p>No tasks yet. Schedule the next step.</p>}
            {d.tasks.map((t: Row) => (
              <label className="task-item" key={t.id}>
                <TaskCheckbox
                  title={t.title}
                  completed={t.completed}
                  onToggle={(completed) =>
                    mutate("/tasks/" + t.id, "PATCH", {
                      completed,
                    })
                  }
                />
                <span>
                  <strong>{t.title}</strong>
                  <small>
                    Due {day(t.dueDate)} · {t.completed ? "Completed" : "Open"}
                  </small>
                </span>
              </label>
            ))}
          </section>
          <section className="panel notes">
            <h2>Conversation notes</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                if (
                  await mutate("/opportunities/" + d.id + "/notes", "POST", {
                    body: note,
                  })
                )
                  setNote("");
                setSaving(false);
              }}
            >
              <label htmlFor="note">
                Add a note
                <textarea
                  id="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  required
                  maxLength={10000}
                  rows={3}
                  placeholder="What happened? What’s next?"
                />
              </label>
              <button className="primary" disabled={saving}>
                {saving ? "Adding…" : "Add note"}
              </button>
            </form>
            {!d.notes.length && <p>No notes yet.</p>}
            {d.notes.map((n: Row) => (
              <article className="note" key={n.id}>
                <div>
                  <strong>{n.author.name}</strong>
                  <time>
                    {new Date(n.createdAt).toLocaleString("en-US", {
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </time>
                  <button className="danger-link" onClick={() => removeNote(n)}>
                    Delete note
                  </button>
                </div>
                <p className="preserve">{n.body}</p>
              </article>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
