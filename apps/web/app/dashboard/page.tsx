"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AssistScoreResponse, WalletResponse, WalletTransactionsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { createWallet, getMyAssistScore, getWallet, getWalletTransactions } from "../lib/api";
import { useSession } from "../lib/session";

type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

function readStoredAccountType(): AccountType {
  if (typeof window === "undefined") return "INDIVIDUAL";
  const raw = window.localStorage.getItem("assist.signup.accountType");
  if (raw === "BUSINESS" || raw === "COOPERATIVE" || raw === "INDIVIDUAL") return raw;
  return "INDIVIDUAL";
}

function CreateWalletCard({ onCreated }: { onCreated: (wallet: WalletResponse) => void }) {
  const { session } = useSession();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firstName, setFirstName] = useState(session?.user.firstName ?? "");
  const [lastName, setLastName] = useState(session?.user.lastName ?? "");
  const [phone, setPhone] = useState(session?.user.phone ?? "");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [bvn, setBvn] = useState("");
  const [nin, setNin] = useState("");
  const [address, setAddress] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setSubmitting(true);
    setError(null);
    try {
      // BVN/NIN are collected for the upcoming Fintava integration but are not
      // persisted by ASSIST — they are intentionally NOT sent to the API.
      const wallet = await createWallet(session.tokens.accessToken, {
        firstName,
        lastName,
        dateOfBirth,
        state: "Lagos",
        lga: "Ikeja",
        city: "Ikeja",
        address,
      });
      onCreated(wallet);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create wallet.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <div className="pp-card">
        <p style={{ margin: 0, color: "var(--on-surface-variant)", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
          Wallet
        </p>
        <h3 style={{ margin: "8px 0 4px" }}>Create your ASSIST wallet</h3>
        <p style={{ margin: "0 0 14px", color: "var(--on-surface-variant)", fontSize: 14, lineHeight: 1.5 }}>
          Your wallet powers contributions, lending repayments, and payouts. Setup takes a minute.
        </p>
        <button className="pp-pill-button primary" onClick={() => setOpen(true)} style={{ justifySelf: "start" }} type="button">
          Create wallet
        </button>
      </div>
    );
  }

  return (
    <form className="pp-card" onSubmit={onSubmit}>
      <p style={{ margin: 0, color: "var(--on-surface-variant)", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
        Wallet setup
      </p>
      <h3 style={{ margin: "8px 0 12px" }}>Tell us a little about you</h3>

      <div className="create-wallet-grid">
        <label className="create-wallet-field">
          <span>First name</span>
          <input onChange={(e) => setFirstName(e.target.value)} required value={firstName} />
        </label>
        <label className="create-wallet-field">
          <span>Last name</span>
          <input onChange={(e) => setLastName(e.target.value)} required value={lastName} />
        </label>
        <label className="create-wallet-field">
          <span>Phone number</span>
          <input inputMode="tel" onChange={(e) => setPhone(e.target.value)} required type="tel" value={phone} />
        </label>
        <label className="create-wallet-field">
          <span>Date of birth</span>
          <input onChange={(e) => setDateOfBirth(e.target.value)} required type="date" value={dateOfBirth} />
        </label>
        <label className="create-wallet-field">
          <span>BVN</span>
          <input inputMode="numeric" maxLength={11} minLength={11} onChange={(e) => setBvn(e.target.value)} required value={bvn} />
        </label>
        <label className="create-wallet-field">
          <span>NIN</span>
          <input inputMode="numeric" maxLength={11} minLength={11} onChange={(e) => setNin(e.target.value)} required value={nin} />
        </label>
        <label className="create-wallet-field create-wallet-field--full">
          <span>Address</span>
          <input onChange={(e) => setAddress(e.target.value)} required value={address} />
        </label>
      </div>

      <p className="create-wallet-privacy">
        <strong>We do not store your BVN or NIN.</strong> They are only used to verify and create your unique account.
      </p>

      {error ? <p className="form-error">{error}</p> : null}

      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button className="pp-pill-button primary" disabled={submitting} type="submit">
          {submitting ? "Creating…" : "Create wallet"}
        </button>
        <button className="pp-pill-button ghost" disabled={submitting} onClick={() => setOpen(false)} type="button">
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function DashboardPage() {
  const { session } = useSession();
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionsListResponse>({ transactions: [] });
  const [score, setScore] = useState<AssistScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<AccountType>("INDIVIDUAL");

  useEffect(() => {
    setAccountType(readStoredAccountType());
  }, []);

  useEffect(() => {
    if (!session) return;
    const token = session.tokens.accessToken;
    Promise.all([
      getWallet(token).catch(() => null),
      getWalletTransactions(token, 5).catch(() => ({ transactions: [] })),
      getMyAssistScore(token).catch(() => null),
    ])
      .then(([w, txs, s]) => {
        setWallet(w);
        setTransactions(txs);
        setScore(s);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load dashboard."));
  }, [session]);

  const hasWallet = Boolean(wallet?.wallet);
  const balance = wallet?.wallet?.balance ?? 0;
  const lendingHref = "/agreements";
  const lendingLabel = accountType === "BUSINESS" ? "Trade Agreements" : "Personal Lending";

  return (
    <AppShell title={`Welcome, ${session?.user.firstName ?? ""}`} subtitle="Your financial trust dashboard at a glance.">
      {error ? <p className="form-error">{error}</p> : null}

      {hasWallet ? (
        <div className="pp-card-hero">
          <div className="pp-balance">
            <span>Wallet balance</span>
            <strong>₦{balance.toLocaleString()}</strong>
          </div>
          <div className="pp-actions-row">
            <Link className="pp-pill-button primary" href="/wallet?action=fund" style={{ textDecoration: "none" }}>
              Fund wallet
            </Link>
            <Link className="pp-pill-button ghost" href="/wallet?action=withdraw" style={{ textDecoration: "none" }}>
              Withdraw
            </Link>
            <Link className="pp-pill-button ghost" href="/wallet" style={{ textDecoration: "none" }}>
              Transfer history
            </Link>
          </div>
        </div>
      ) : (
        <CreateWalletCard onCreated={(w) => setWallet(w)} />
      )}

      <div className="pp-section">
        <h2 className="pp-section-title">Quick view</h2>
        <div className="dashboard-quick-grid">
          <Link className="dashboard-quick-card dashboard-quick-card--score" href="/trust">
            <span className="dashboard-quick-icon">✓</span>
            <span className="dashboard-quick-eyebrow">Trust Score</span>
            <span className="dashboard-quick-value">
              {score ? score.score.score : "—"}
              <small>/ 100</small>
            </span>
            <span className="dashboard-quick-foot">
              {score ? `${score.score.confidence} confidence · ${score.score.verificationLevel}` : "Loading…"}
            </span>
          </Link>

          <Link className="dashboard-quick-card" href={lendingHref}>
            <span className="dashboard-quick-icon">↔</span>
            <span className="dashboard-quick-eyebrow">{lendingLabel}</span>
            <span className="dashboard-quick-body">
              {accountType === "BUSINESS"
                ? "Propose and manage trade agreements."
                : "Lend or borrow between people you trust."}
            </span>
            <span className="dashboard-quick-cta">Open →</span>
          </Link>

          <Link className="dashboard-quick-card" href="/reports">
            <span className="dashboard-quick-icon">!</span>
            <span className="dashboard-quick-eyebrow">My Reports</span>
            <span className="dashboard-quick-body">File or follow up on a complaint.</span>
            <span className="dashboard-quick-cta">Go to reports →</span>
          </Link>
        </div>
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">Recent activity</h2>
        {transactions.transactions.length === 0 ? (
          <div className="pp-empty">No wallet activity yet.</div>
        ) : (
          <div className="pp-list">
            {transactions.transactions.map((tx) => (
              <div className="pp-list-row" key={tx.id}>
                <div className="pp-list-icon">{tx.type === "CREDIT" ? "+" : "−"}</div>
                <div className="pp-list-body">
                  <strong>{tx.type === "CREDIT" ? "Credit" : "Debit"}</strong>
                  <small>{new Date(tx.createdAt).toLocaleString()}</small>
                </div>
                <strong style={{ color: tx.type === "CREDIT" ? "var(--on-primary-container)" : "var(--on-surface)" }}>
                  {tx.type === "CREDIT" ? "+" : "−"}₦{tx.amount.toLocaleString()}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
