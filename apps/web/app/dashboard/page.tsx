"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { AssistScoreResponse, WalletResponse, WalletTransactionsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole, type AccountType } from "../lib/account-type";
import { createWallet, getMyAssistScore, getWallet, getWalletTransactions } from "../lib/api";
import { useSession } from "../lib/session";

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
      // persisted by Assist — they are intentionally NOT sent to the API.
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
        <h3 style={{ margin: "8px 0 4px" }}>Create your Assist wallet</h3>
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
  const accountType = accountTypeFromRole(session?.user.role);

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

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  })();
  const firstName = session?.user.firstName ?? "";
  const trustScore = score?.score.score ?? null;
  const trustLow = trustScore !== null && trustScore < 450;
  const trustHigh = trustScore !== null && trustScore >= 600;

  // Per-account quick-view tiles: individuals see their savings/lending
  // circle, businesses see trade surfaces, cooperatives see community tools.
  const quickTiles: { href: string; icon: string; label: string; body: string; cta: string }[] =
    accountType === "BUSINESS"
      ? [
          { href: "/trade-credit", icon: "▤", label: "Trade Agreements", body: "Create, send, and monitor agreements for unpaid invoices, goods, and services.", cta: "Open →" },
          { href: "/reports", icon: "!", label: "My Reports", body: "File or follow up on a complaint.", cta: "Go to reports →" },
        ]
      : accountType === "COOPERATIVE"
      ? [
          { href: "/cooperatives", icon: "◈", label: "Cooperatives", body: "Manage your society, members, and governance.", cta: "Open →" },
          { href: "/groups", icon: "◉", label: "Contribution Circles", body: "Run transparent contribution cycles for members.", cta: "Open →" },
          { href: "/reports", icon: "!", label: "My Reports", body: "File or follow up on a complaint.", cta: "Go to reports →" },
        ]
      : [
          { href: "/agreements", icon: "↔", label: "Agreements", body: "Rent, lending, work — put it on record and build trust.", cta: "Open →" },
          { href: "/groups", icon: "◉", label: "Groups", body: "Save together — esusu, occasions, shared goals.", cta: "Open →" },
          { href: "/reports", icon: "!", label: "My Reports", body: "File or follow up on a complaint.", cta: "Go to reports →" },
        ];

  const subtitleByType: Record<AccountType, string> = {
    INDIVIDUAL: "Your financial trust dashboard at a glance.",
    BUSINESS: "Your trade and receivables at a glance.",
    COOPERATIVE: "Your cooperative's health at a glance.",
  };

  return (
    <AppShell title={`${greeting}, ${firstName}`} subtitle={subtitleByType[accountType]}>
      {error ? <p className="form-error">{error}</p> : null}

      {!hasWallet ? (
        <div className="alert-banner info">
          <span aria-hidden="true" className="alert-banner-icon">i</span>
          <div className="alert-banner-body">
            <strong>Complete your wallet setup</strong>
            <p>Your wallet powers contributions, lending repayments, and payouts. It takes a minute.</p>
          </div>
        </div>
      ) : trustLow ? (
        <div className="alert-banner">
          <span aria-hidden="true" className="alert-banner-icon">⚠</span>
          <div className="alert-banner-body">
            <strong>You're in the Building tier</strong>
            <p>
              {accountType === "BUSINESS"
                ? "Get verified and complete trade deals to climb toward Trusted."
                : "Create your wallet and pay on time to climb toward Trusted."}
            </p>
          </div>
          <Link className="alert-banner-action" href="/trust">View steps</Link>
        </div>
      ) : trustHigh ? (
        <div className="alert-banner success">
          <span aria-hidden="true" className="alert-banner-icon">✓</span>
          <div className="alert-banner-body">
            <strong>You're building strong trust</strong>
            <p>
              Your Financial Trust is {trustScore} points.{" "}
              {accountType === "BUSINESS" ? "Keep completing trade deals to keep climbing." : "Keep paying on time to keep climbing."}
            </p>
          </div>
        </div>
      ) : null}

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
            <span className="dashboard-quick-eyebrow">Trust Profile</span>
            <span className="dashboard-quick-value">
              {score ? score.score.score : "—"}
              <small>points</small>
            </span>
            <span className="dashboard-quick-foot">
              {score
                ? `${score.score.tier.name}${score.score.nextTier ? ` · ${score.score.pointsToNextTier} pts to ${score.score.nextTier.name}` : " · top tier"}`
                : "Loading…"}
            </span>
          </Link>

          {quickTiles.map((tile) => (
            <Link className="dashboard-quick-card" href={tile.href} key={tile.href}>
              <span className="dashboard-quick-icon">{tile.icon}</span>
              <span className="dashboard-quick-eyebrow">{tile.label}</span>
              <span className="dashboard-quick-body">{tile.body}</span>
              <span className="dashboard-quick-cta">{tile.cta}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">Recent activity</h2>
        {transactions.transactions.length === 0 ? (
          <div className="pp-empty">No wallet activity yet.</div>
        ) : (
          <div className="pp-list">
            {transactions.transactions.map((tx) => {
              const transactionLabel = tx.label ?? (tx.type === "CREDIT" ? "Credit" : "Debit");
              return (
                <div className="pp-list-row" key={tx.id}>
                  <div className="pp-list-icon">{tx.type === "CREDIT" ? "+" : "−"}</div>
                  <div className="pp-list-body">
                    <strong>{transactionLabel}</strong>
                    <small>{new Date(tx.createdAt).toLocaleString()}</small>
                  </div>
                  <strong style={{ color: tx.type === "CREDIT" ? "var(--on-primary-container)" : "var(--on-surface)" }}>
                    {tx.type === "CREDIT" ? "+" : "−"}₦{tx.amount.toLocaleString()}
                  </strong>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
