"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { P2PAgreementsMineListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { listMyP2PAgreements } from "../lib/api";
import { useSession } from "../lib/session";

type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

function readStoredAccountType(): AccountType {
  if (typeof window === "undefined") return "INDIVIDUAL";
  const raw = window.localStorage.getItem("assist.signup.accountType");
  if (raw === "BUSINESS" || raw === "COOPERATIVE" || raw === "INDIVIDUAL") return raw;
  return "INDIVIDUAL";
}

function statusTone(status: string) {
  if (status === "COMPLETED") return { color: "var(--primary)", label: "Completed" };
  if (status === "ACTIVE") return { color: "var(--primary)", label: "Active" };
  if (status === "PROPOSED") return { color: "var(--tertiary, #9a6400)", label: "Proposed" };
  if (status === "DEFAULTED") return { color: "var(--error, #b00020)", label: "Defaulted" };
  return { color: "var(--on-surface-variant)", label: status };
}

type Filter = "all" | "lending" | "borrowing" | "active" | "completed";

export default function AgreementsPage() {
  const { session } = useSession();
  const [data, setData] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<AccountType>("INDIVIDUAL");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    setAccountType(readStoredAccountType());
  }, []);

  useEffect(() => {
    if (!session) return;
    listMyP2PAgreements(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load agreements."));
  }, [session]);

  const pageTitle = accountType === "BUSINESS" ? "Trade Agreements" : "Personal Lending";
  const pageSubtitle =
    accountType === "BUSINESS"
      ? "Trade agreements where you're the seller or buyer."
      : "Lending agreements you're a party to.";
  const counterpartyLabel = accountType === "BUSINESS" ? "Counterparty" : "Other party";
  const proposeLabel = accountType === "BUSINESS" ? "Propose trade agreement" : "Propose lending";

  const summary = useMemo(() => {
    const stats = { totalLent: 0, totalBorrowed: 0, outstanding: 0, active: 0 };
    for (const agreement of data.agreements) {
      const isLender = agreement.lenderId === session?.user.id;
      if (isLender) stats.totalLent += agreement.principalAmount;
      else stats.totalBorrowed += agreement.principalAmount;
      stats.outstanding += agreement.outstanding;
      if (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") stats.active += 1;
    }
    return stats;
  }, [data.agreements, session?.user.id]);

  const filtered = useMemo(() => {
    if (filter === "all") return data.agreements;
    if (filter === "lending")
      return data.agreements.filter((a) => a.lenderId === session?.user.id);
    if (filter === "borrowing")
      return data.agreements.filter((a) => a.lenderId !== session?.user.id);
    if (filter === "active")
      return data.agreements.filter((a) => a.status === "ACTIVE" || a.status === "PROPOSED");
    if (filter === "completed")
      return data.agreements.filter((a) => a.status === "COMPLETED");
    return data.agreements;
  }, [data.agreements, filter, session?.user.id]);

  const proposeAction = (
    <Link className="pp-pill-button primary" href="/agreements?action=propose" style={{ textDecoration: "none" }}>
      + {proposeLabel}
    </Link>
  );

  return (
    <AppShell title={pageTitle} subtitle={pageSubtitle} actions={proposeAction}>
      {error ? <p className="form-error">{error}</p> : null}

      <div className="lending-summary-grid">
        <div className="lending-summary-card lending-summary-card--feature">
          <span className="lending-summary-eyebrow">Outstanding</span>
          <strong>₦{summary.outstanding.toLocaleString()}</strong>
          <span className="lending-summary-foot">{summary.active} active agreement{summary.active === 1 ? "" : "s"}</span>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">{accountType === "BUSINESS" ? "Receivable" : "You've lent"}</span>
          <strong>₦{summary.totalLent.toLocaleString()}</strong>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">{accountType === "BUSINESS" ? "Payable" : "You've borrowed"}</span>
          <strong>₦{summary.totalBorrowed.toLocaleString()}</strong>
        </div>
      </div>

      <div className="pp-section">
        <div className="lending-filter-row">
          <h2 className="pp-section-title" style={{ marginBottom: 0 }}>Agreements</h2>
          <div className="lending-filter-pills">
            {([
              ["all", "All"],
              ["active", "Active"],
              ["lending", accountType === "BUSINESS" ? "Selling" : "Lending"],
              ["borrowing", accountType === "BUSINESS" ? "Buying" : "Borrowing"],
              ["completed", "Completed"],
            ] as const).map(([key, label]) => (
              <button
                className={`lending-filter-pill${filter === key ? " active" : ""}`}
                key={key}
                onClick={() => setFilter(key)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="groups-empty-state">
            <div className="groups-empty-icon">↔</div>
            <div>
              <h3 style={{ margin: 0 }}>
                {data.agreements.length === 0 ? "No agreements yet" : "Nothing matches this filter"}
              </h3>
              <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                {data.agreements.length === 0
                  ? `Propose your first ${accountType === "BUSINESS" ? "trade" : "lending"} agreement to get started.`
                  : "Try another filter above."}
              </p>
            </div>
          </div>
        ) : (
          <div className="lending-card-grid">
            {filtered.map((agreement) => {
              const isLender = agreement.lenderId === session?.user.id;
              const tone = statusTone(agreement.status);
              const dueDate = new Date(agreement.dueAt);
              const isOverdue =
                (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
              const total = agreement.principalAmount + (agreement.interestAmount ?? 0);
              const paidPct = total > 0
                ? Math.max(0, Math.min(100, Math.round(((total - agreement.outstanding) / total) * 100)))
                : 0;
              return (
                <div className="lending-card" key={agreement.id}>
                  <div className="lending-card-stripe" style={{ background: tone.color }} />
                  <div className="lending-card-body">
                    <div className="lending-card-head">
                      <span className={`lending-card-role lending-card-role--${isLender ? "lender" : "borrower"}`}>
                        {isLender ? (accountType === "BUSINESS" ? "Selling" : "Lending") : (accountType === "BUSINESS" ? "Buying" : "Borrowing")}
                      </span>
                      <span className="lending-card-status" style={{ color: tone.color }}>
                        {isOverdue ? "Overdue" : tone.label}
                      </span>
                    </div>
                    <div className="lending-card-principal">
                      <span>Principal</span>
                      <strong>₦{agreement.principalAmount.toLocaleString()}</strong>
                    </div>
                    <div className="lending-card-meta">
                      <div>
                        <span>Outstanding</span>
                        <strong>₦{agreement.outstanding.toLocaleString()}</strong>
                      </div>
                      <div>
                        <span>Due</span>
                        <strong>{dueDate.toLocaleDateString()}</strong>
                      </div>
                    </div>
                    <div className="lending-card-progress">
                      <div className="lending-card-progress-row">
                        <span>{counterpartyLabel} repayment</span>
                        <span>{paidPct}%</span>
                      </div>
                      <div className="lending-card-track">
                        <div
                          className="lending-card-fill"
                          style={{ width: `${paidPct}%`, background: tone.color }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
