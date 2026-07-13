"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { P2PAgreementsMineListResponse, PublicP2PAgreement } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import {
  cancelP2PAgreement,
  evaluateP2PAgreement,
  listMyP2PAgreements,
  proposeP2PAgreement,
  repayP2PAgreement,
  respondToP2PAgreement
} from "../lib/api";
import { useSession } from "../lib/session";

function statusTone(status: string) {
  if (status === "COMPLETED") return { color: "var(--primary)", label: "Completed" };
  if (status === "ACTIVE") return { color: "var(--primary)", label: "Active" };
  if (status === "PROPOSED") return { color: "var(--tertiary, #9a6400)", label: "Proposed" };
  if (status === "DEFAULTED") return { color: "var(--error, #b00020)", label: "Defaulted" };
  return { color: "var(--on-surface-variant)", label: status };
}

type Filter = "all" | "lending" | "borrowing" | "active" | "completed";

function toWhatsAppNumber(raw: string) {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return digits;
}

function localAppUrl(path: string) {
  const base =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return `${base.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export default function AgreementsPage() {
  const { session } = useSession();
  const router = useRouter();
  const [data, setData] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [repaymentAmounts, setRepaymentAmounts] = useState<Record<string, string>>({});
  const [busyAgreementId, setBusyAgreementId] = useState<string | null>(null);
  const accountType = accountTypeFromRole(session?.user.role);
  const [filter, setFilter] = useState<Filter>("all");
  const [borrowerEmail, setBorrowerEmail] = useState("");
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerPhone, setBorrowerPhone] = useState("");
  const [principalAmount, setPrincipalAmount] = useState("10000");
  const [interestAmount, setInterestAmount] = useState("0");
  const [purpose, setPurpose] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [borrowerWhatsappOptIn, setBorrowerWhatsappOptIn] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createdAgreement, setCreatedAgreement] = useState<PublicP2PAgreement | null>(null);
  const [createdBorrowerName, setCreatedBorrowerName] = useState("");
  const [createdBorrowerPhone, setCreatedBorrowerPhone] = useState("");

  useEffect(() => {
    if (!session) return;
    if (accountType === "BUSINESS") {
      router.replace("/trade-credit");
      return;
    }
    listMyP2PAgreements(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load agreements."));
  }, [accountType, router, session]);

  async function refreshAgreements() {
    if (!session) return;
    setData(await listMyP2PAgreements(session.tokens.accessToken));
  }

  async function runAgreementAction(agreementId: string, action: () => Promise<string>) {
    setBusyAgreementId(agreementId);
    setError(null);
    setMessage(null);
    try {
      const nextMessage = await action();
      await refreshAgreements();
      setMessage(nextMessage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update agreement.");
    } finally {
      setBusyAgreementId(null);
    }
  }

  async function onRespond(agreementId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) return;
    await runAgreementAction(agreementId, async () => {
      await respondToP2PAgreement(session.tokens.accessToken, agreementId, status);
      return status === "ACCEPTED"
        ? "Agreement accepted. Funds have been disbursed to the borrower wallet."
        : "Agreement declined.";
    });
  }

  async function onCancel(agreementId: string) {
    if (!session) return;
    await runAgreementAction(agreementId, async () => {
      await cancelP2PAgreement(session.tokens.accessToken, agreementId);
      return "Agreement cancelled.";
    });
  }

  async function onRepay(agreementId: string) {
    if (!session) return;
    const amount = Number(repaymentAmounts[agreementId]);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid repayment amount.");
      return;
    }
    await runAgreementAction(agreementId, async () => {
      await repayP2PAgreement(session.tokens.accessToken, agreementId, amount);
      setRepaymentAmounts((current) => ({ ...current, [agreementId]: "" }));
      return "Repayment recorded.";
    });
  }

  async function onEvaluate(agreementId: string) {
    if (!session) return;
    await runAgreementAction(agreementId, async () => {
      await evaluateP2PAgreement(session.tokens.accessToken, agreementId);
      return "Agreement evaluated.";
    });
  }

  async function onCreateAgreement() {
    if (!session) return;
    const principal = Number(principalAmount);
    const interest = Number(interestAmount) || 0;
    if (!borrowerEmail.trim() && !borrowerPhone.trim()) {
      setError("Enter the borrower's phone number or Assist email.");
      return;
    }
    if (!borrowerEmail.trim() && borrowerName.trim().length < 2) {
      setError("Enter the borrower's name when creating a phone-only invite.");
      return;
    }
    if (!Number.isFinite(principal) || principal < 1000 || !dueAt) {
      setError("Enter a principal amount of at least NGN 1,000 and a due date.");
      return;
    }
    setError(null);
    setMessage(null);
    setIsCreating(true);
    try {
      const created = await proposeP2PAgreement(session.tokens.accessToken, {
        borrowerEmail: borrowerEmail.trim() || undefined,
        borrowerName: borrowerName.trim() || undefined,
        borrowerPhone: borrowerPhone.trim() || undefined,
        borrowerWhatsappOptIn: borrowerPhone.trim() ? borrowerWhatsappOptIn : undefined,
        principalAmount: principal,
        interestAmount: interest,
        purpose: purpose.trim() || undefined,
        governingLawCountry: "NG",
        dueAt: new Date(dueAt).toISOString()
      });
      setCreatedAgreement(created.agreement);
      setCreatedBorrowerName(borrowerName.trim() || borrowerEmail.trim() || "Borrower");
      setCreatedBorrowerPhone(borrowerPhone.trim());
      await refreshAgreements();
      setBorrowerEmail("");
      setBorrowerName("");
      setBorrowerPhone("");
      setPrincipalAmount("10000");
      setInterestAmount("0");
      setPurpose("");
      setDueAt("");
      setBorrowerWhatsappOptIn(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create lending agreement.");
    } finally {
      setIsCreating(false);
    }
  }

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
    <Link className="pp-pill-button primary" href="#lending-create" style={{ textDecoration: "none" }}>
      + {proposeLabel}
    </Link>
  );
  const createdWaNumber = toWhatsAppNumber(createdBorrowerPhone);
  const createdInviteLink =
    createdAgreement && createdWaNumber.length >= 11
      ? `https://wa.me/${createdWaNumber}?text=${encodeURIComponent(
          `${createdBorrowerName}, a lending agreement has been prepared for NGN ${createdAgreement.principalAmount.toLocaleString()}. Total repayable: NGN ${(createdAgreement.principalAmount + (createdAgreement.interestAmount ?? 0)).toLocaleString()}. Due date: ${new Date(createdAgreement.dueAt).toLocaleDateString()}.\n\nReview and accept here: ${localAppUrl(`/agreements/${createdAgreement.id}`)}`
        )}`
      : null;

  return (
    <AppShell title={pageTitle} subtitle={pageSubtitle} actions={proposeAction}>
      {error ? <p className="form-error">{error}</p> : null}
      {message ? <p className="form-success">{message}</p> : null}

      {accountType !== "BUSINESS" ? (
        <section className="trade-create-layout" id="lending-create">
          <div className="trade-create-main">
            <div className="trade-step-header">
              <span>Create lending agreement</span>
              <span>Borrower, amount, and repayment terms</span>
            </div>
            <div className="trade-form-card trade-form-card--accent">
              <div className="trade-card-kicker">Borrower details</div>
              <div className="form-row">
                <label>
                  <span>Borrower Assist email</span>
                  <input onChange={(event) => setBorrowerEmail(event.target.value)} placeholder="borrower@assist.local" value={borrowerEmail} />
                </label>
                <label>
                  <span>Borrower phone</span>
                  <input inputMode="tel" onChange={(event) => setBorrowerPhone(event.target.value)} placeholder="+234..." value={borrowerPhone} />
                </label>
              </div>
              <label className="form-label" htmlFor="borrower-name">Borrower name</label>
              <input id="borrower-name" onChange={(event) => setBorrowerName(event.target.value)} placeholder="Required for phone-only invite" value={borrowerName} />
              <label className="trade-toggle-card" style={{ marginTop: 12 }}>
                <span>
                  <strong>WhatsApp invite</strong>
                  <small>Prepare a message after creation</small>
                </span>
                <input checked={borrowerWhatsappOptIn} disabled={!borrowerPhone.trim()} onChange={(event) => setBorrowerWhatsappOptIn(event.target.checked)} type="checkbox" />
              </label>
            </div>
            <div className="trade-form-card trade-form-card--soft">
              <div className="trade-card-kicker">Loan terms</div>
              <div className="form-row">
                <label>
                  <span>Principal amount</span>
                  <input inputMode="numeric" onChange={(event) => setPrincipalAmount(event.target.value)} value={principalAmount} />
                </label>
                <label>
                  <span>Interest / fee</span>
                  <input inputMode="numeric" onChange={(event) => setInterestAmount(event.target.value)} value={interestAmount} />
                </label>
              </div>
              <label className="form-label" htmlFor="p2p-due">Due date</label>
              <input id="p2p-due" onChange={(event) => setDueAt(event.target.value)} type="date" value={dueAt} />
              <label className="form-label" htmlFor="p2p-purpose">Purpose</label>
              <textarea id="p2p-purpose" onChange={(event) => setPurpose(event.target.value)} placeholder="Purpose or context for the loan" rows={3} value={purpose} />
            </div>
          </div>
          <aside className="trade-create-side trade-document-preview">
            <div className="trade-document-toolbar">
              <div>
                <span className="trade-card-kicker">Agreement summary</span>
                <strong>Personal lending agreement</strong>
              </div>
              <span className="trade-document-status">Draft</span>
            </div>
            <div className="trade-document-meta">
              <div>
                <span>Borrower</span>
                <strong>{borrowerName || borrowerEmail || "Borrower"}</strong>
                <small>{borrowerPhone ? "Phone invite available" : "Add phone for WhatsApp"}</small>
              </div>
              <div>
                <span>Total repayable</span>
                <strong>NGN {((Number(principalAmount) || 0) + (Number(interestAmount) || 0)).toLocaleString()}</strong>
                <small>{dueAt ? `Due ${new Date(dueAt).toLocaleDateString()}` : "Select due date"}</small>
              </div>
            </div>
            <pre className="trade-document-body">{[
              "Personal Lending Agreement",
              "",
              `Lender: ${session?.user.firstName ?? ""} ${session?.user.lastName ?? ""}`.trim(),
              `Borrower: ${borrowerName || borrowerEmail || "Borrower"}`,
              "Country/Law reference: Nigeria. This record preserves the parties' loan terms and electronic acceptance evidence.",
              "",
              `1. Principal: NGN ${(Number(principalAmount) || 0).toLocaleString()}.`,
              `2. Interest/fee: NGN ${(Number(interestAmount) || 0).toLocaleString()}.`,
              `3. Total repayable: NGN ${((Number(principalAmount) || 0) + (Number(interestAmount) || 0)).toLocaleString()}.`,
              `4. Due date: ${dueAt ? new Date(dueAt).toLocaleDateString("en-NG") : "To be selected"}.`,
              `5. Purpose: ${purpose || "Personal lending between the parties."}`,
              "6. Acceptance: Borrower acceptance through the Assist review link records the agreed document version for future reference."
            ].join("\n")}</pre>
          </aside>
          <div className="trade-create-footer">
            <label className="trade-consent">
              <input checked readOnly type="checkbox" />
              <span>Borrower acceptance is required before the lending agreement becomes active.</span>
            </label>
            <button className="pp-pill-button primary" disabled={isCreating} onClick={onCreateAgreement} type="button">
              {isCreating ? "Creating..." : "Generate lending agreement"}
            </button>
          </div>
        </section>
      ) : null}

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
              const isBusy = busyAgreementId === agreement.id;
              const repaymentAmount = repaymentAmounts[agreement.id] ?? "";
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
                    {!isLender && agreement.status === "PROPOSED" ? (
                      <div className="lending-card-actions">
                        <button
                          className="pp-pill-button primary lending-card-action"
                          disabled={isBusy}
                          onClick={() => onRespond(agreement.id, "ACCEPTED")}
                          type="button"
                        >
                          Accept
                        </button>
                        <button
                          className="pp-pill-button ghost lending-card-action"
                          disabled={isBusy}
                          onClick={() => onRespond(agreement.id, "DECLINED")}
                          type="button"
                        >
                          Decline
                        </button>
                      </div>
                    ) : null}
                    {isLender && agreement.status === "PROPOSED" ? (
                      <button
                        className="pp-pill-button ghost lending-card-action"
                        disabled={isBusy}
                        onClick={() => onCancel(agreement.id)}
                        type="button"
                      >
                        Cancel proposal
                      </button>
                    ) : null}
                    {!isLender && agreement.status === "ACTIVE" ? (
                      <div className="lending-repay-row">
                        <label className="form-label" htmlFor={`repay-${agreement.id}`}>
                          Repayment amount
                        </label>
                        <div className="lending-repay-controls">
                          <input
                            className="form-input"
                            id={`repay-${agreement.id}`}
                            inputMode="decimal"
                            min="1"
                            onChange={(event) =>
                              setRepaymentAmounts((current) => ({
                                ...current,
                                [agreement.id]: event.target.value
                              }))
                            }
                            placeholder="Amount"
                            type="number"
                            value={repaymentAmount}
                          />
                          <button
                            className="pp-pill-button primary lending-card-action"
                            disabled={isBusy || !repaymentAmount}
                            onClick={() => onRepay(agreement.id)}
                            type="button"
                          >
                            Repay
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {isLender && isOverdue && agreement.status === "ACTIVE" ? (
                      <button
                        className="pp-pill-button ghost lending-card-action"
                        disabled={isBusy}
                        onClick={() => onEvaluate(agreement.id)}
                        type="button"
                      >
                        Evaluate overdue
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {createdAgreement ? (
        <div className="success-modal-backdrop" role="presentation">
          <section aria-modal="true" className="trade-success-panel success-modal-card" role="dialog">
            <div className="trade-success-mark">✓</div>
            <div className="trade-success-copy">
              <span className="trade-card-kicker">Lending agreement created</span>
              <h2>Your agreement is successfully created</h2>
              <p>
                Share the review link with the borrower. First-time borrowers can create their Assist account while
                accepting; existing borrowers will be asked to sign in.
              </p>
            </div>
            <div className="trade-success-grid">
              <div>
                <span>Borrower</span>
                <strong>{createdBorrowerName}</strong>
              </div>
              <div>
                <span>Principal</span>
                <strong>NGN {createdAgreement.principalAmount.toLocaleString()}</strong>
              </div>
              <div>
                <span>Due date</span>
                <strong>{new Date(createdAgreement.dueAt).toLocaleDateString()}</strong>
              </div>
            </div>
            <div className="trade-success-actions">
              <Link className="pp-pill-button primary" href={`/agreements/${createdAgreement.id}`} style={{ textDecoration: "none" }} target="_blank">
                Preview agreement
              </Link>
              {createdInviteLink ? (
                <a className="pp-pill-button primary" href={createdInviteLink} rel="noopener noreferrer" target="_blank">
                  Send WhatsApp notice
                </a>
              ) : null}
              <button className="pp-pill-button" onClick={() => setCreatedAgreement(null)} type="button">
                Close
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
