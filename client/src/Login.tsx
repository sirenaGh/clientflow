import { Activity, ArrowRight } from "lucide-react";
import { useState } from "react";
import { api, setCsrf, User } from "./shared";

export function Login({
  error,
  demoEnabled,
  onLogin,
}: {
  error: string;
  demoEnabled: boolean;
  onLogin: (u: User) => void;
}) {
  const [message, setMessage] = useState(error),
    [busy, setBusy] = useState(false);
  return (
    <div className="login-layout">
      <section className="login-story">
        <a className="brand" href="#">
          <span className="brand-icon">
            <Activity />
          </span>
          ClientFlow.
        </a>
        <div>
          <div className="eyebrow">RELATIONSHIPS IN MOTION</div>
          <h1>
            Your next chapter
            <br />
            starts with a<br />
            <em>conversation.</em>
          </h1>
          <p>
            One workspace for your customers, your pipeline,
            <br />
            and everything that moves your business forward.
          </p>
          <div className="login-line">
            <span>Connect</span>
            <i />
            <span>Develop</span>
            <i />
            <span>Grow</span>
          </div>
        </div>
        <small>Customer relationships. Clearly connected.</small>
      </section>
      <section className="login-form">
        <div className="eyebrow">WELCOME TO YOUR WORKSPACE</div>
        <h2>Good to see you.</h2>
        <p>Sign in to keep your relationships moving.</p>
        {message && (
          <div role="alert" className="alert error">
            {message}
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const f = new FormData(e.currentTarget);
            try {
              const s = await api("/auth/session");
              setCsrf(s.csrf);
              const r = await api("/auth/login", "POST", {
                email: f.get("email"),
                password: f.get("password"),
              });
              setCsrf(r.csrf);
              onLogin(r.user);
            } catch (err) {
              setMessage((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email address
            <input
              type="email"
              name="email"
              autoComplete="username"
              required
              placeholder="you@company.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
            />
          </label>
          <button className="primary" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
            <ArrowRight size={18} />
          </button>
        </form>
        {demoEnabled && (
          <div className="demo-entry">
            <button
              className="demo-button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setMessage("");
                try {
                  const session = await api("/auth/session");
                  setCsrf(session.csrf);
                  const result = await api("/auth/demo", "POST");
                  setCsrf(result.csrf);
                  onLogin(result.user);
                } catch (err) {
                  setMessage((err as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Try demo <ArrowRight size={18} />
            </button>
            <p>
              Explore a temporary workspace with sample data. No account
              required.
            </p>
          </div>
        )}
        <p className="login-help">
          Need access? Ask your workspace administrator.
          <br />
          Development accounts are configured during local setup.
        </p>
      </section>
    </div>
  );
}
