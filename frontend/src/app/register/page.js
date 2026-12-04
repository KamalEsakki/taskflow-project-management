"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await register(fullName, email, password);
      router.push("/dashboard/developer");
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
          <h2>Start tracking your assigned tickets clearly.</h2>
          <p>
            Create a developer account to view your assigned projects, log daily hours, and collaborate with your Project Manager.
          </p>
        </div>

        <div className="auth-showcase-footer">
          Role-based access enforced on FastAPI &amp; PostgreSQL
        </div>
      </aside>

      <div className="auth-form-pane">
        <section className="auth-card" aria-labelledby="register-heading">
          <div className="auth-header">
            <h1 id="register-heading">Create your account</h1>
            <p>Register as a developer to access your personal workspace.</p>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="reg-name">Full name</label>
              <input
                id="reg-name"
                name="full_name"
                type="text"
                placeholder="Arjun Kumar"
                autoComplete="name"
                minLength={2}
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-email">Email address</label>
              <input
                id="reg-email"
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
              <label htmlFor="reg-password">Password</label>
              <div className="password-field">
                <input
                  id="reg-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Minimum 6 characters"
                  autoComplete="new-password"
                  minLength={6}
                  aria-describedby="reg-pw-hint"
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
              <span id="reg-pw-hint" className="field-hint">
                Minimum 6 characters.
              </span>
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: "0.25rem" }} disabled={submitting}>
              {submitting ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p style={{ marginTop: "1.35rem", fontSize: "0.9rem", textAlign: "center", color: "var(--text-muted)" }}>
            Already have an account? <Link href="/login">Sign in</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
