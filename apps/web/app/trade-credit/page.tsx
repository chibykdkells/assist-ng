"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { TradeCreditAgreementsMineListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { listMyTradeCreditAgreements } from "../lib/api";
import { useSession } from "../lib/session";

function statusTone(status: string) {
  if (status === "COMPLETED") return { color: "var(--primary)", label: "Completed" };
  if (status === "ACTIVE") return { color: "var(--primary)", label: "Active" };
  if (status === "PROPOSED") return { color: "var(--tertiary, #9a6400)", label: "Proposed" };
  if (status === "DEFAULTED") return { color: "var(--error, #b00020)", label: "Defaulted" };
  return { color: "var(--on-surface-variant)", label: status };
}

type Filter = "all" | "supplying" | "buying" | "active" | "completed";

export default function TradeCreditPage() {
  const { session } = useSession();
  const [data, setData] = useState<TradeCreditAgreementsMineListResponse>({ agreements: [] });
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!session) return;
    listMyTradeCreditAgreements(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load."));
  }, [session]);

  const stats = useMemo(() => {
    const out = { receivable: 0, payable: 0, outstanding: 0, active: 0 };
    for (const agreement of data.agreements) {
      const isSupplier = agreement.supplierId === session?.user.id;
      if (isSupplier) out.receivable += agreement.creditAmount;
      else out.payable += agreement.creditAmount;
      out.outstanding += agreement.outstanding;
      if (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") out.active += 1;
    }
    return out;
  }, [data.agreements, session?.user.id]);

  const filtered = useMemo(() => {
    if (filter === "all") return data.agreements;
    if (filter === "supplying")
      return data.agreements.filter((a) => a.supplierId === session?.user.id);
    if (filter === "buying")
      return data.agreements.filter((a) => a.supplierId !== session?.user.id);
    if (filter === "active")
      return data.agreements.filter((a) => a.status === "ACTIVE" || a.status === "PROPOSED");
    if (filter === "completed")
      return data.agreements.filter((a) => a.status === "COMPLETED");
    return data.agreements;
  }, [data.agreements, filter, session?.user.id]);

  const proposeAction = (
    <Link className="pp-pill-button primary" href="/trade-credit?action=propose" style={{ textDecoration: "none" }}>
      + Issue trade credit
    </Link>
  );

  return (
    <AppShell
      title="Trade Credit"
      subtitle="Goods supplied on credit, evaluated against the buyer's Assist Trust Score."
      actions={proposeAction}
    >
      {error ? <p className="form-error">{error}</p> : null}

      <div className="lending-summary-grid">
        <div className="lending-summary-card lending-summary-card--feature">
          <span className="lending-summary-eyebrow">Outstanding</span>
          <strong>₦{stats.outstanding.toLocaleString()}</strong>
          <span className="lending-summary-foot">{stats.active} active agreement{stats.active === 1 ? "" : "s"}</span>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">Receivable</span>
          <strong>₦{stats.receivable.toLocaleString()}</strong>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">Payable</span>
          <strong>₦{stats.payable.toLocaleString()}</strong>
        </div>
      </div>

      <div className="pp-section">
        <div className="lending-filter-row">
          <h2 className="pp-section-title" style={{ marginBottom: 0 }}>Agreements</h2>
          <div className="lending-filter-pills">
            {([
              ["all", "All"],
              ["active", "Active"],
              ["supplying", "Supplying"],
              ["buying", "Buying"],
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
            <div className="groups-empty-icon">▤</div>
            <div>
              <h3 style={{ margin: 0 }}>
                {data.agreements.length === 0 ? "No trade credit yet" : "Nothing matches this filter"}
              </h3>
              <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                {data.agreements.length === 0
                  ? "Issue trade credit to a buyer or accept one extended to you."
                  : "Try another filter above."}
              </p>
            </div>
          </div>
        ) : (
          <div className="lending-card-grid">
            {filtered.map((agreement) => {
              const isSupplier = agreement.supplierId === session?.user.id;
              const tone = statusTone(agreement.status);
              const dueDate = new Date(agreement.dueAt);
              const isOverdue =
                (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
              const total = agreement.creditAmount;
              const paidPct = total > 0
                ? Math.max(0, Math.min(100, Math.round(((total - agreement.outstanding) / total) * 100)))
                : 0;
              return (
                <div className="lending-card" key={agreement.id}>
                  <div className="lending-card-stripe" style={{ background: tone.color }} />
                  <div className="lending-card-body">
                    <div className="lending-card-head">
                      <span className={`lending-card-role lending-card-role--${isSupplier ? "lender" : "borrower"}`}>
                        {isSupplier ? "Supplying" : "Buying"}
                      </span>
                      <span className="lending-card-status" style={{ color: tone.color }}>
                        {isOverdue ? "Overdue" : tone.label}
                      </span>
                    </div>
                    <div className="lending-card-principal">
                      <span>{agreement.goodsDescription || "Trade credit"}</span>
                      <strong>₦{agreement.creditAmount.toLocaleString()}</strong>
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
                        <span>Repayment</span>
                        <span>{paidPct}%</span>
                      </div>
                      <div className="lending-card-track">
                        <div className="lending-card-fill" style={{ width: `${paidPct}%`, background: tone.color }} />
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
