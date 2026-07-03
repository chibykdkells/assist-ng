"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { forgotPassword, resetPassword } from "../lib/api";

type Step = "request" | "reset" | "done";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("request");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);

  async function onRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await forgotPassword(email.trim());
      setStep("reset");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to request a reset.");
    } finally {
      setSubmitting(false);
    }
  }

  async function onReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await resetPassword(email.trim(), token.trim(), newPassword);
      setStep("done");
      window.setTimeout(() => router.replace("/signin"), 2500);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>Assist NG</strong>
            <small>Financial Trust Infrastructure</small>
          </span>
        </div>
        <div>
          <p className="eyebrow">Account recovery</p>
          <h1>Locked out? We've got you.</h1>
          <p style={{ maxWidth: 480 }}>
            Enter the email on your account and we'll send a reset code. Your groups, agreements, and trust score stay
            exactly where you left them.
          </p>
        </div>
        <div className="signup-note">
          <strong>Never shared</strong>
          <span>Reset codes expire quickly and we never ask for your password by email or WhatsApp.</span>
        </div>
      </section>

      <section className="auth-panel">
        {step === "request" ? (
          <form className="auth-form" onSubmit={onRequest}>
            <div>
              <p className="eyebrow">Forgot password</p>
              <h2 style={{ marginBottom: 6 }}>Reset your password</h2>
              <p style={{ color: "var(--on-surface-variant)", fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                Enter your account email and we'll send you a reset code.
              </p>
            </div>
            <label>
              <span>Email</span>
              <input
                autoComplete="email"
                inputMode="email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
            {error ? <p className="form-error">{error}</p> : null}
            <button className="pp-pill-button primary" disabled={submitting} type="submit">
              {submitting ? "Sending…" : "Send reset code"}
            </button>
            <p style={{ textAlign: "center", fontSize: 13, color: "var(--on-surface-variant)", margin: 0 }}>
              Remembered it?{" "}
              <Link href="/signin" style={{ color: "var(--primary)", fontWeight: 700 }}>Back to sign in</Link>
            </p>
          </form>
        ) : null}

        {step === "reset" ? (
          <form className="auth-form" onSubmit={onReset}>
            <div>
              <p className="eyebrow">Check your email</p>
              <h2 style={{ marginBottom: 6 }}>Enter your reset code</h2>
              <p style={{ color: "var(--on-surface-variant)", fontSize: 14, lineHeight: 1.5, margin: 0 }}>
                If an account exists for <strong style={{ color: "var(--on-surface)" }}>{email}</strong>, a reset code
                is on its way. In this environment delivery is mocked — any 4+ character code is accepted.
              </p>
            </div>
            <label>
              <span>Reset code</span>
              <input
                minLength={4}
                onChange={(event) => setToken(event.target.value)}
                placeholder="1234"
                required
                value={token}
              />
            </label>
            <label>
              <span>New password (at least 8 characters)</span>
              <div className="password-field">
                <input
                  autoComplete="new-password"
                  minLength={8}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type={passwordVisible ? "text" : "password"}
                  value={newPassword}
                />
                <button
                  aria-label={passwordVisible ? "Hide password" : "Show password"}
                  className="password-toggle"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  type="button"
                >
                  {passwordVisible ? "Hide" : "Show"}
                </button>
              </div>
            </label>
            {error ? <p className="form-error">{error}</p> : null}
            <button className="pp-pill-button primary" disabled={submitting} type="submit">
              {submitting ? "Resetting…" : "Reset password"}
            </button>
            <button
              className="pp-pill-button ghost"
              disabled={submitting}
              onClick={() => setStep("request")}
              type="button"
            >
              Use a different email
            </button>
          </form>
        ) : null}

        {step === "done" ? (
          <div className="auth-form" style={{ textAlign: "center" }}>
            <div className="alert-banner success" style={{ textAlign: "left" }}>
              <span aria-hidden="true" className="alert-banner-icon">✓</span>
              <div className="alert-banner-body">
                <strong>Password updated</strong>
                <p>Taking you to sign in…</p>
              </div>
            </div>
            <Link className="pp-pill-button primary" href="/signin" style={{ textDecoration: "none" }}>
              Sign in now
            </Link>
          </div>
        ) : null}
      </section>
    </main>
  );
}
