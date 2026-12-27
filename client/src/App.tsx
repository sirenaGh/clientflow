import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckSquare,
  Columns3,
  LogOut,
  Plus,
  Search,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { Login } from "./Login";
import { OpportunityDetail } from "./OpportunityDetail";
import { RecordForm } from "./RecordForm";
import {
  api,
  ApiError,
  day,
  endpoints,
  icons,
  label,
  money,
  Page,
  Row,
  setCsrf,
  stages,
  User,
} from "./shared";
import { TaskCheckbox } from "./TaskCheckbox";

export function App() {
  const [user, setUser] = useState<User | null>(null),
    [demoEnabled, setDemoEnabled] = useState(false),
    [boot, setBoot] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [page, setPage] = useState<Page>("Overview"),
    [data, setData] = useState<Row>({ items: [], total: 0 }),
    [summary, setSummary] = useState<Row>({}),
    [loading, setLoading] = useState(false),
    [q, setQ] = useState(""),
    [current, setCurrent] = useState(1),
    [filter, setFilter] = useState("upcoming");
  const [detail, setDetail] = useState<Row | null>(null),
    [form, setForm] = useState<{ kind: string; record?: Row } | null>(null),
    [confirm, setConfirm] = useState<{ path: string; name: string } | null>(
      null,
    ),
    [revision, setRevision] = useState(0);
  const refresh = () => setRevision((v) => v + 1);
  const sessionGeneration = React.useRef(0);
  const bootSession = React.useRef<Promise<Row> | null>(null);
  useEffect(() => {
    const expired = () => {
      sessionGeneration.current++;
      setCsrf("");
      setUser(null);
      setDetail(null);
      setForm(null);
      setConfirm(null);
      setData({ items: [], total: 0 });
      setSummary({});
      setPage("Overview");
      setCurrent(1);
      setQ("");
      setFilter("upcoming");
      setNotice("");
      setError("Your session has expired. Sign in again.");
    };
    window.addEventListener("session-expired", expired);
    return () => window.removeEventListener("session-expired", expired);
  }, []);
  React.useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [user?.id, page, detail?.id]);
  useEffect(() => {
    // Reuse one bootstrap request when development StrictMode re-runs effects.
    // Two anonymous responses could otherwise replace the cookie/token pair.
    bootSession.current ??= api("/auth/session");
    bootSession.current
      .then((s) => {
        setCsrf(s.csrf);
        setDemoEnabled(s.demoEnabled);
        setUser(s.user);
      })
      .catch((e) => setError(e.message))
      .finally(() => setBoot(false));
  }, []);
  useEffect(() => {
    if (!user) return;
    let live = true;
    const check = () => {
      void api("/auth/session")
        .then((s) => {
          if (live && !s.user)
            window.dispatchEvent(new Event("session-expired"));
        })
        .catch(() => {
          /* A network failure does not imply an expired session. */
        });
    };
    const timer = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [user]);
  useEffect(() => {
    if (!user) return;
    let live = true;
    setLoading(true);
    setError("");
    const query = `?page=${current}&q=${encodeURIComponent(q)}${page === "Tasks" ? "&filter=" + filter : ""}`;
    Promise.all([
      api("/summary"),
      page === "Overview"
        ? Promise.resolve({ items: [], total: 0 })
        : api("/" + endpoints[page] + query),
    ])
      .then(([s, d]) => {
        if (live) {
          setSummary(s);
          const last = Math.max(1, Math.ceil(d.total / (d.pageSize || 10)));
          if (current > last) {
            setData({ items: [], total: d.total });
            setCurrent(last);
            return;
          }
          setData(d);
        }
      })
      .catch((e) => {
        if (live && !(e instanceof ApiError && e.status === 401))
          setError(e.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user, page, q, current, filter, revision]);
  async function openOpportunity(id: number) {
    const generation = sessionGeneration.current;
    try {
      const result = await api("/opportunities/" + id);
      if (generation === sessionGeneration.current) setDetail(result);
    } catch (e) {
      if (generation === sessionGeneration.current)
        setError((e as Error).message);
    }
  }
  async function mutate(path: string, method: string, body?: unknown) {
    const generation = sessionGeneration.current;
    try {
      await api(path, method, body);
      if (generation !== sessionGeneration.current) return false;
      const deletedDetail =
        method === "DELETE" && detail && path === "/opportunities/" + detail.id;
      if (deletedDetail) {
        setDetail(null);
        setPage("Pipeline");
      }
      setNotice(method === "DELETE" ? "Record deleted" : "Changes saved");
      setError("");
      refresh();
      if (detail && !deletedDetail) await openOpportunity(detail.id);
      return true;
    } catch (e) {
      if (generation === sessionGeneration.current)
        setError((e as Error).message);
      return false;
    }
  }
  function navigate(p: Page) {
    setData({ items: [], total: 0 });
    setPage(p);
    setDetail(null);
    setQ("");
    setCurrent(1);
    setNotice("");
  }
  if (boot)
    return (
      <div className="boot" role="status">
        Opening your workspace…
      </div>
    );
  if (!user)
    return (
      <Login
        error={error}
        demoEnabled={demoEnabled}
        onLogin={(u) => {
          setUser(u);
          setError("");
        }}
      />
    );
  const title = detail
    ? detail.title
    : page === "Overview"
      ? "A clearer view. A stronger pipeline."
      : page;
  async function signOut() {
    try {
      await api("/auth/logout", "POST");
      sessionGeneration.current++;
      setCsrf("");
      setUser(null);
      setData({ items: [], total: 0 });
      setSummary({});
      setDetail(null);
      setForm(null);
      setConfirm(null);
      setCurrent(1);
      setQ("");
      setPage("Overview");
      setError("");
      setNotice("");
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401))
        setError((e as Error).message);
    }
  }
  return (
    <div className="shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("Overview");
          }}
        >
          <span className="brand-icon">
            <Activity size={24} />
          </span>
          ClientFlow<span className="brand-dot">.</span>
        </a>
        <div className="workspace-label">SALES WORKSPACE</div>
        <nav aria-label="Main navigation">
          {(Object.keys(icons) as Page[]).map((p) => {
            const Icon = icons[p];
            return (
              <button
                key={p}
                aria-label={p}
                className={page === p ? "nav active" : "nav"}
                onClick={() => navigate(p)}
                aria-current={page === p ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{p}</span>
                {p === "Pipeline" && (
                  <span className="nav-count">
                    {summary.openOpportunities ?? "—"}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-note">
            <span className="live-dot" /> A little more momentum.
            <p>Your relationships, moving forward.</p>
          </div>
          <div className="identity">
            <span className="avatar">
              {user.name
                .split(" ")
                .map((s) => s[0])
                .join("")}
            </span>
            <div>
              <strong>{user.name}</strong>
              <small>
                {user.role === "ADMIN"
                  ? "Administrator"
                  : "Sales representative"}
              </small>
            </div>
            <button
              className="icon-button"
              aria-label={user.isDemo ? "Exit demo" : "Sign out"}
              onClick={signOut}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span>
            Workspace <span className="slash">/</span> <strong>{page}</strong>
          </span>
          <span className="top-date">
            {new Date().toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            })}{" "}
            <span className="timezone">UTC</span>
          </span>
        </header>
        <div className="content">
          {user.isDemo && (
            <section className="demo-banner" aria-label="Demo workspace">
              <div>
                <strong>Demo workspace</strong>
                <p>
                  Changes are temporary. Do not enter personal or confidential
                  information. Access lasts one hour.
                </p>
              </div>
              <button onClick={signOut}>Exit demo</button>
            </section>
          )}
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {detail
                  ? "OPPORTUNITY DETAILS"
                  : page === "Overview"
                    ? "YOUR BUSINESS, AT A GLANCE"
                    : "RELATIONSHIPS IN MOTION"}
              </div>
              <h1>{title}</h1>
              <p>
                {detail
                  ? detail.company.name
                  : page === "Overview"
                    ? `Welcome back, ${user.name.split(" ")[0]}. Here’s where things stand.`
                    : page === "Companies"
                      ? "The organizations behind your next opportunity."
                      : page === "Contacts"
                        ? "Good business starts with the right people."
                        : page === "Pipeline"
                          ? "Turn promising conversations into lasting partnerships."
                          : "Keep the next step in sight."}
              </p>
            </div>
            {page !== "Overview" && !detail && (
              <button
                className="primary"
                onClick={(e) => {
                  e.currentTarget.focus();
                  setForm({ kind: endpoints[page] });
                }}
              >
                <Plus size={17} />{" "}
                {page === "Pipeline"
                  ? "New opportunity"
                  : page === "Tasks"
                    ? "New task"
                    : page === "Contacts"
                      ? "New contact"
                      : "New company"}
              </button>
            )}
          </div>
          {error && (
            <div className="alert error" role="alert">
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">
                ×
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              {notice}
              <button
                onClick={() => setNotice("")}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          )}
          {loading && (
            <div className="loading" role="status">
              Updating workspace…
            </div>
          )}
          {detail ? (
            <OpportunityDetail
              detail={detail}
              onBack={() => setDetail(null)}
              onEdit={() => setForm({ kind: "opportunities", record: detail })}
              onTask={() =>
                setForm({
                  kind: "tasks",
                  record: {
                    opportunityId: detail.id,
                    assignedToId: detail.assignedToId,
                  },
                })
              }
              onDelete={() =>
                setConfirm({
                  path: "/opportunities/" + detail.id,
                  name: detail.title,
                })
              }
              mutate={mutate}
              removeNote={(n) =>
                setConfirm({ path: "/notes/" + n.id, name: "this note" })
              }
            />
          ) : page === "Overview" ? (
            <>
              <div className="metrics">
                {[
                  [
                    "Companies",
                    summary.companies,
                    Building2,
                    "Organizations in your workspace",
                  ],
                  [
                    "Open opportunities",
                    summary.openOpportunities,
                    Columns3,
                    "All stages before Won or Lost",
                  ],
                  [
                    "Open pipeline value",
                    summary.openValue === undefined
                      ? "—"
                      : money(summary.openValue),
                    ArrowUpRight,
                    "Estimated USD value of open deals",
                  ],
                  [
                    "Won value",
                    summary.wonValue === undefined
                      ? "—"
                      : money(summary.wonValue),
                    CheckSquare,
                    "Total USD value of won deals",
                  ],
                  [
                    "Overdue tasks",
                    summary.overdueTasks,
                    Activity,
                    "Incomplete tasks before today (UTC)",
                  ],
                ].map(([name, value, Icon, desc]) => {
                  const I = Icon as typeof Building2;
                  return (
                    <div className="metric" key={String(name)}>
                      <div className="metric-top">
                        <span>{String(name)}</span>
                        <I size={18} />
                      </div>
                      <strong>{value ?? "—"}</strong>
                      <small>{String(desc)}</small>
                    </div>
                  );
                })}
              </div>
              <div className="overview-grid">
                <section className="panel journey">
                  <div className="section-kicker">MAKE YOUR NEXT MOVE</div>
                  <h2>
                    Good relationships.
                    <br />
                    Real opportunities.
                  </h2>
                  <p>
                    Build your customer network, keep conversations moving, and
                    make every follow-up count.
                  </p>
                  <button
                    className="primary"
                    onClick={() => navigate("Pipeline")}
                  >
                    Explore your pipeline <ArrowRight size={17} />
                  </button>
                  <div className="journey-path">
                    <span>Connect</span>
                    <i />
                    <span>Develop</span>
                    <i />
                    <span>Close</span>
                  </div>
                </section>
                <section className="panel quick">
                  <h2>Your workspace</h2>
                  <p>A focused place for the entire sales journey.</p>
                  {(
                    [
                      ["Companies", "Build your customer network"],
                      ["Contacts", "Find the right conversation"],
                      ["Tasks", "Follow through on the details"],
                    ] as [Page, string][]
                  ).map(([p, d]) => {
                    const I = icons[p];
                    return (
                      <button key={p} onClick={() => navigate(p)}>
                        <span className="quick-icon">
                          <I size={21} />
                        </span>
                        <span>
                          <strong>{p}</strong>
                          <small>{d}</small>
                        </span>
                        <ArrowUpRight size={19} />
                      </button>
                    );
                  })}
                </section>
              </div>
              <div className="footnote">
                <span className="live-dot" /> All metrics reflect records you’re
                authorized to access. Values are estimates in USD.
              </div>
            </>
          ) : (
            <>
              <div className="toolbar">
                <label className="search">
                  <Search size={18} />
                  <input
                    aria-label={`Search ${page.toLowerCase()}`}
                    placeholder={`Search ${page === "Pipeline" ? "opportunities" : page.toLowerCase()}…`}
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setCurrent(1);
                    }}
                  />
                </label>
                {page === "Tasks" && (
                  <label className="filter">
                    Show{" "}
                    <select
                      aria-label="Task filter"
                      value={filter}
                      onChange={(e) => {
                        setFilter(e.target.value);
                        setCurrent(1);
                      }}
                    >
                      {["upcoming", "overdue", "completed", "all"].map((f) => (
                        <option key={f} value={f}>
                          {label(f)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <span className="record-count">
                  {data.total} matching records · all pages
                </span>
              </div>
              {page === "Pipeline" ? (
                <div className="board">
                  {stages.map((stage) => {
                    const rows = data.items.filter(
                      (r: Row) => r.stage === stage,
                    );
                    return (
                      <section className="lane" key={stage}>
                        <h2>
                          <span className={"stage-dot " + stage} />
                          {label(stage)}
                          <small className="page-count-label">
                            on this page
                          </small>
                          <span>{rows.length}</span>
                        </h2>
                        {rows.map((r: Row) => (
                          <article className="deal" key={r.id}>
                            <div className="deal-company">{r.company.name}</div>
                            <button
                              className="deal-title"
                              onClick={() => openOpportunity(r.id)}
                            >
                              {r.title}
                            </button>
                            <strong>{money(r.value)}</strong>
                            <div className="deal-meta">
                              <span>Close {day(r.expectedCloseDate)}</span>
                              <span
                                className="tiny-avatar"
                                title={r.assignedTo.name}
                              >
                                {r.assignedTo.name
                                  .split(" ")
                                  .map((s: string) => s[0])
                                  .join("")}
                              </span>
                            </div>
                            <label className="stage-label">
                              Stage
                              <select
                                aria-label={`Stage for ${r.title}`}
                                value={r.stage}
                                onChange={(e) =>
                                  mutate(
                                    "/opportunities/" + r.id + "/stage",
                                    "PATCH",
                                    { stage: e.target.value },
                                  )
                                }
                              >
                                {stages.map((s) => (
                                  <option key={s} value={s}>
                                    {label(s)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </article>
                        ))}
                        {!rows.length && (
                          <p className="lane-empty">
                            No opportunities on this page
                          </p>
                        )}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {(page === "Companies"
                          ? [
                              "Company",
                              "Industry",
                              "Representative",
                              "Contacts",
                              "Actions",
                            ]
                          : page === "Contacts"
                            ? [
                                "Contact",
                                "Company",
                                "Email",
                                "Phone",
                                "Actions",
                              ]
                            : [
                                "Task",
                                "Opportunity",
                                "Due date (UTC)",
                                "Status",
                                "Actions",
                              ]
                        ).map((h) => (
                          <th key={h}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((r: Row) => (
                        <tr key={r.id}>
                          {page === "Companies" ? (
                            <>
                              <td>
                                <strong>{r.name}</strong>
                                <small>{r.website || "No website added"}</small>
                              </td>
                              <td>{r.industry || "—"}</td>
                              <td>{r.assignedTo.name}</td>
                              <td>{r._count.contacts}</td>
                            </>
                          ) : page === "Contacts" ? (
                            <>
                              <td>
                                <strong>{r.name}</strong>
                                <small>{r.jobTitle || "No title added"}</small>
                              </td>
                              <td>{r.company.name}</td>
                              <td>{r.email || "—"}</td>
                              <td>{r.phone || "—"}</td>
                            </>
                          ) : (
                            <>
                              <td>
                                <strong>{r.title}</strong>
                                <small>{r.assignedTo.name}</small>
                              </td>
                              <td>
                                <button
                                  className="text-button"
                                  onClick={() =>
                                    openOpportunity(r.opportunityId)
                                  }
                                >
                                  {r.opportunity.title}
                                </button>
                              </td>
                              <td>{day(r.dueDate)}</td>
                              <td>
                                <label className="check">
                                  <TaskCheckbox
                                    completed={r.completed}
                                    title={r.title}
                                    onToggle={(completed) =>
                                      mutate("/tasks/" + r.id, "PATCH", {
                                        completed,
                                      })
                                    }
                                  />
                                  {r.completed ? "Completed" : "Open"}
                                </label>
                              </td>
                            </>
                          )}
                          <td>
                            <div className="actions">
                              <button
                                onClick={async (event) => {
                                  event.currentTarget.focus();
                                  try {
                                    const record = await api(
                                      "/" + endpoints[page] + "/" + r.id,
                                    );
                                    setForm({ kind: endpoints[page], record });
                                  } catch (e) {
                                    if (!(
                                      e instanceof ApiError && e.status === 401
                                    ))
                                      setError((e as Error).message);
                                  }
                                }}
                              >
                                View / edit
                              </button>
                              <button
                                className="danger-link"
                                onClick={(e) => {
                                  e.currentTarget.focus();
                                  setConfirm({
                                    path: "/" + endpoints[page] + "/" + r.id,
                                    name: r.name || r.title,
                                  });
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!data.items.length && !loading && (
                    <div className="empty">
                      <Building2 size={30} />
                      <h2>
                        {q
                          ? "No matches found"
                          : "Room for your next connection"}
                      </h2>
                      <p>
                        {q
                          ? "Try a different search."
                          : "Create your first record to start moving forward."}
                      </p>
                    </div>
                  )}
                </div>
              )}
              <div className="pagination">
                <span>
                  {data.total
                    ? `Page ${Math.min(current, Math.ceil(data.total / 10))} of ${Math.ceil(data.total / 10)}`
                    : "No records"}
                </span>
                <div>
                  <button
                    disabled={current === 1 || loading}
                    onClick={() => setCurrent((n) => n - 1)}
                  >
                    Previous
                  </button>
                  <button
                    disabled={current * 10 >= data.total || loading}
                    onClick={() => setCurrent((n) => n + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
              {page === "Pipeline" && (
                <p className="footnote">
                  Column counts show cards on the current page (up to 10 across
                  all columns). Record totals include all matching
                  opportunities; dashboard metrics include all authorized
                  records.
                </p>
              )}
            </>
          )}
          <footer>
            ClientFlow <span>Built around better relationships.</span>
          </footer>
        </div>
      </main>
      {form && (
        <RecordForm
          kind={form.kind}
          record={form.record}
          user={user}
          close={() => setForm(null)}
          saved={() => {
            setForm(null);
            setNotice("Record saved");
            refresh();
            if (detail) void openOpportunity(detail.id);
          }}
        />
      )}
      {confirm && (
        <Dialog title="Delete record?" close={() => setConfirm(null)}>
          <p>
            Delete <strong>{confirm.name}</strong>? This cannot be undone.
            Linked records must be removed first.
          </p>
          <div className="dialog-actions">
            <button onClick={() => setConfirm(null)}>Cancel</button>
            <button
              className="danger"
              onClick={async () => {
                const c = confirm;
                setConfirm(null);
                await mutate(c.path, "DELETE");
              }}
            >
              Delete record
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
