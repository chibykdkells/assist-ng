"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "../lib/session";

const HEADLINE_ENDINGS = ["You Lend.", "You Trade.", "You Contribute.", "Home Delivery."];

export default function SignInPage() {
  const router = useRouter();
  const { session, status, error, signIn } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [headlineIndex, setHeadlineIndex] = useState(0);

  useEffect(() => {
    if (session) {
      router.replace("/dashboard");
    }
  }, [session, router]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setHeadlineIndex((index) => (index + 1) % HEADLINE_ENDINGS.length);
    }, 2600);
    return () => window.clearInterval(intervalId);
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = await signIn(email, password);
    if (next) {
      router.replace("/dashboard");
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-hero">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>ASSIST NG</strong>
            <small>Financial Trust Infrastructure for Everyday Finance</small>
          </span>
        </div>
        <div className="auth-hero-copy">
          <p className="eyebrow">Built for Africa</p>
          <h1>
            <span className="headline-static">Build, Verify, Trust, Before</span>
            <span
              className="headline-rotator"
              key={HEADLINE_ENDINGS[headlineIndex]}
            >
              {HEADLINE_ENDINGS[headlineIndex]}
            </span>
          </h1>
          <p style={{ maxWidth: 480 }}>
            Trust as a Service for personal lending, cooperatives management, business credit management, and payments.
          </p>
        </div>
        <div className="auth-proof-grid">
          <span>
            <strong>ATS</strong>
            <small>Financial trust score built from real financial behavior</small>
          </span>
          <span>
            <strong>Wallet</strong>
            <small>Fund, withdraw, collections, and repayment support</small>
          </span>
          <span>
            <strong>Trust Tiers</strong>
            <small>Level-based verification for individuals, vendors, and businesses.</small>
          </span>
        </div>
      </section>

      <section className="auth-panel">
        <form className="auth-form" onSubmit={onSubmit}>
          <div>
            <p className="eyebrow">WELCOME BACK</p>
            <h2>Sign in to ASSIST</h2>
            <p className="auth-helper">
              Access your ATS score, wallet, trust profile, groups, and verification history.
            </p>
          </div>
          <label>
            <span>Email address</span>
            <input
              autoComplete="email"
              inputMode="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              required
              type="email"
              value={email}
            />
          </label>
          <label>
            <span>Password</span>
            <div className="password-field">
              <input
                autoComplete="current-password"
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                type={passwordVisible ? "text" : "password"}
                value={password}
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
          <button className="pp-pill-button primary" disabled={status === "submitting"} type="submit">
            {status === "submitting" ? "Signing in..." : "Sign in"}
          </button>
          <Link className="auth-forgot-link" href="/forgot-password">
            Forgot password?
          </Link>
        </form>
        <p style={{ color: "var(--on-surface-variant)", fontSize: 13, margin: 0 }}>
          New to ASSIST? <Link href="/signup" style={{ color: "var(--primary)", fontWeight: 800 }}>Create an account</Link>
        </p>
      </section>
    </main>
  );
}
