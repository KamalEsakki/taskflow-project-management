"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const loggedInUser = await login(email, password);
      if (loggedInUser.role === "admin") {
        router.push("/dashboard/admin");
      } else if (loggedInUser.role === "project_manager") {
        router.push("/dashboard/manager");
      } else {
        router.push("/dashboard/developer");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-split">
      <aside className="auth-showcase" aria-label="Platform overview">
        <div className="auth-showcase-brand">
          <div className="brand-mark">TF</div>
          <div>
            <div className="brand-title">TaskFlow</div>
            <span className="brand-sub">Project &amp; Team Management</span>
          </div>
        </div>

        <div className="auth-showcase-hero">
          <h2>Keep projects, tickets, and team progress in one place.</h2>
          <p>
            Built with role-based access control so Admins, Project Managers, and Developers each get the exact tools they need.
          </p>

          <div className="auth-highlights">
            <div className="auth-highlight-item">
              <strong>Admin Control Center</strong>
              <span>Manage users, assign project managers, and track team workload.</span>
            </div>
            <div className="auth-highlight-item">
              <strong>Project Manager Workspace</strong>
              <span>Create TKT tickets with time estimates, set deadlines, and review submissions.</span>
            </div>
            <div className="auth-highlight-item">
              <strong>Developer Queue &amp; Time Logs</strong>
              <span>Update ticket status, log daily work hours, and collaborate via comments.</span>
            </div>
          </div>
        </div>

        <div className="auth-showcase-footer">
          Secured with JWT authentication &amp; PostgreSQL persistence
        </div>
      </aside>

      <div className="auth-form-pane">
        <section className="auth-card" aria-labelledby="login-heading">
          <div className="auth-header">
            <h1 id="login-heading">Welcome back</h1>
            <p>Sign in with your account credentials to continue.</p>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="login-email">Email address</label>
              <input
                id="login-email"
                name="email"
                type="email"
                placeholder="you@company.com"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <div className="password-field">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: "0.25rem" }} disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p style={{ marginTop: "1.35rem", fontSize: "0.9rem", textAlign: "center", color: "var(--text-muted)" }}>
            New developer? <Link href="/register">Create an account</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
