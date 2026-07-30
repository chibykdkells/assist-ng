"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AGREEMENT_TYPES,
  FREQUENCY_LABELS,
  PERIOD_NOUNS,
  uiSpecFor,
  type P2PAgreementsMineListResponse,
  type P2PAgreementType,
  type P2PRepaymentSummary,
  type P2PScheduleFrequency,
  type PublicP2PAgreement
} from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import {
  cancelP2PAgreement,
  evaluateP2PAgreement,
  listMyP2PAgreements,
  lookupP2PBorrower,
  lookupP2PBorrowerByType,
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

type Filter = "all" | "owed-to-me" | "i-owe" | "active" | "completed";

// The payer picks between paying through Assist and reporting a payment made
// outside it. BANK_TRANSFER/CASH both map to "reported"; the exact rail is a
// detail on the receipt, so the picker keeps to the meaningful fork.
type PayMethodChoice = "WALLET" | "BANK_TRANSFER" | "CASH";

type PaymentReceipt = {
  agreement: PublicP2PAgreement;
  repayment: P2PRepaymentSummary;
  shareToken: string | null;
};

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

const naira = (value: number) => `₦${Math.round(value).toLocaleString()}`;

function payMethodLabel(method: P2PRepaymentSummary["method"]) {
  if (method === "WALLET") return "Assist wallet";
  if (method === "BANK_TRANSFER") return "Bank transfer";
  if (method === "CASH") return "Cash";
  return "Other";
}

/**
 * WhatsApp share for a payment receipt. wa.me with no number opens WhatsApp's
 * own recipient picker — the payer chooses who to send to, which is right since
 * the payee may be off-platform. For a reported (unconfirmed) payment the link
 * carries the token so the payee can confirm; the growth copy invites them in.
 */
function buildReceiptShareLink(receipt: PaymentReceipt, documentTitle: string) {
  const { repayment, agreement, shareToken } = receipt;
  const lines = [
    `✓ Paid via Assist — receipt ${repayment.receiptNumber}`,
    `NGN ${repayment.amount.toLocaleString()} for ${documentTitle.toLowerCase()}${
      agreement.subjectReference ? ` (${agreement.subjectReference})` : ""
    }.`
  ];
  if (repayment.confirmation !== "WITNESSED" && shareToken) {
    lines.push(
      "",
      `Confirm you received it: ${localAppUrl(`/receipts/${repayment.id}?token=${shareToken}`)}`,
      "",
      "On Assist you can document your tenants, issue rent receipts, and send payment reminders — at zero cost. Get started free above."
    );
  } else {
    lines.push("", `View receipt: ${localAppUrl(`/receipts/${repayment.id}`)}`);
  }
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

/**
 * Date preview only — the API owns the real schedule. Mirrors addPeriods() in
 * apps/api/src/modules/p2p-agreements/agreement-types.ts, including the
 * month-end clamp, so what the user sees before creating matches what's issued.
 */
function addPeriods(start: Date, frequency: P2PScheduleFrequency, count: number) {
  const next = new Date(start.getTime());
  if (frequency === "ONE_OFF" || count === 0) return next;
  const monthsPer = frequency === "MONTHLY" ? 1 : frequency === "QUARTERLY" ? 3 : 12;
  const targetDay = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + monthsPer * count);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(targetDay, lastDay));
  return next;
}

type FormState = {
  counterpartyEmail: string;
  counterpartyName: string;
  counterpartyPhone: string;
  amount: string;
  interestEnabled: boolean;
  interestAmount: string;
  subjectReference: string;
  depositAmount: string;
  frequency: P2PScheduleFrequency;
  periodCount: string;
  startAt: string;
  dueAt: string;
  purpose: string;
  whatsappOptIn: boolean;
  requireDirectDebit: boolean;
};

const emptyForm: FormState = {
  counterpartyEmail: "",
  counterpartyName: "",
  counterpartyPhone: "",
  amount: "",
  interestEnabled: false,
  interestAmount: "",
  subjectReference: "",
  depositAmount: "",
  frequency: "ONE_OFF",
  periodCount: "1",
  startAt: "",
  dueAt: "",
  purpose: "",
  whatsappOptIn: false,
  requireDirectDebit: false
};

export default function AgreementsPage() {
  const { session } = useSession();
  const router = useRouter();
  const [data, setData] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyAgreementId, setBusyAgreementId] = useState<string | null>(null);
  const [borrowerLookup, setBorrowerLookup] = useState<any>(null);
  const [isLookingUpBorrower, setIsLookingUpBorrower] = useState(false);
  const accountType = accountTypeFromRole(session?.user.role);
  const [filter, setFilter] = useState<Filter>("all");

  // Payment flow: a modal where the payer picks how they paid (through Assist,
  // or outside it), and a receipt afterward they can share on WhatsApp.
  const [payFor, setPayFor] = useState<PublicP2PAgreement | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PayMethodChoice>("WALLET");
  const [payReference, setPayReference] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);

  // Create flow lives in a modal, opened on demand, rather than sitting expanded
  // on the page ahead of the agreements the user actually came to see.
  const [createOpen, setCreateOpen] = useState(false);
  const [chosenType, setChosenType] = useState<P2PAgreementType | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showDetails, setShowDetails] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdAgreement, setCreatedAgreement] = useState<PublicP2PAgreement | null>(null);
  const [createdName, setCreatedName] = useState("");
  const [createdPhone, setCreatedPhone] = useState("");

  const spec = chosenType ? uiSpecFor(chosenType) : null;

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

  useEffect(() => {
    if (!createOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCreate();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [createOpen]);

  function openCreate() {
    setForm(emptyForm);
    setChosenType(null);
    setShowDetails(false);
    setCreateError(null);
    setCreateOpen(true);
  }

  function closeCreate() {
    setCreateOpen(false);
  }

  function pickType(type: P2PAgreementType) {
    const picked = uiSpecFor(type);
    setChosenType(type);
    setCreateError(null);
    setForm((prev) => ({
      ...prev,
      frequency: picked.allowedFrequencies[0],
      // A tenancy defaults to the common Nigerian case: two years, paid yearly.
      periodCount: picked.allowedFrequencies[0] === "ONE_OFF" ? "1" : type === "RENT" ? "2" : "6"
    }));
  }

  async function refreshAgreements() {
    if (!session) return;
    setData(await listMyP2PAgreements(session.tokens.accessToken));
  }

  async function onLookupBorrower() {
    if (!session || !chosenType || !form.counterpartyEmail.trim()) return;
    setError(null);
    setIsLookingUpBorrower(true);
    try {
      // Use type-specific lookup for all agreement types
      const lookupResult = chosenType === "LENDING"
        ? await lookupP2PBorrower(session.tokens.accessToken, form.counterpartyEmail.trim())
        : await lookupP2PBorrowerByType(session.tokens.accessToken, form.counterpartyEmail.trim(), chosenType);

      setBorrowerLookup(lookupResult);

      // Auto-enable direct debit for high-risk borrowers (LENDING only)
      if (chosenType === "LENDING" &&
          (lookupResult.onTimePaymentRate < 70 || lookupResult.defaultedAgreementsCount > 0 ||
           lookupResult.financialTrustTier === "NEW" || lookupResult.financialTrustTier === "GROWING")) {
        setForm((prev) => ({ ...prev, requireDirectDebit: true }));
      }
    } catch (caught) {
      setBorrowerLookup(null);
      setError(caught instanceof Error ? caught.message : "Unable to look up borrower.");
    } finally {
      setIsLookingUpBorrower(false);
    }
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
    const agreement = data.agreements.find((item) => item.id === agreementId);
    const disburses = agreement ? uiSpecFor(agreement.agreementType).disbursesOnAcceptance : true;
    await runAgreementAction(agreementId, async () => {
      await respondToP2PAgreement(session.tokens.accessToken, agreementId, status);
      if (status === "DECLINED") return "Agreement declined.";
      return disburses
        ? "Agreement accepted. Funds have been disbursed to the borrower wallet."
        : "Agreement accepted. Payments will be recorded against it as they're made.";
    });
  }

  async function onCancel(agreementId: string) {
    if (!session) return;
    await runAgreementAction(agreementId, async () => {
      await cancelP2PAgreement(session.tokens.accessToken, agreementId);
      return "Agreement cancelled.";
    });
  }

  function openPayment(agreement: PublicP2PAgreement) {
    setPayFor(agreement);
    setPayAmount(String(agreement.outstanding));
    setPayMethod("WALLET");
    setPayReference("");
    setPayError(null);
  }

  async function onSubmitPayment() {
    if (!session || !payFor) return;
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayError("Enter a valid amount.");
      return;
    }
    if (amount > payFor.outstanding) {
      setPayError(`That's more than the ₦${payFor.outstanding.toLocaleString()} outstanding.`);
      return;
    }
    setPayError(null);
    setIsPaying(true);
    try {
      const result = await repayP2PAgreement(session.tokens.accessToken, payFor.id, {
        amount,
        method: payMethod,
        payerReference: payMethod === "WALLET" ? undefined : payReference.trim() || undefined
      });
      await refreshAgreements();
      if (result.repayment) {
        // Show a receipt the payer can share — the growth loop and the record
        // in one screen.
        setReceipt({
          agreement: result.agreement ?? payFor,
          repayment: result.repayment,
          shareToken: result.shareToken ?? null
        });
      } else {
        setMessage("Payment recorded.");
      }
      setPayFor(null);
    } catch (caught) {
      setPayError(caught instanceof Error ? caught.message : "Unable to record the payment.");
    } finally {
      setIsPaying(false);
    }
  }

  async function onEvaluate(agreementId: string) {
    if (!session) return;
    await runAgreementAction(agreementId, async () => {
      await evaluateP2PAgreement(session.tokens.accessToken, agreementId);
      return "Agreement evaluated.";
    });
  }

  const isScheduled = form.frequency !== "ONE_OFF";
  const periodCount = Math.max(1, Number(form.periodCount) || 1);
  const amountValue = Number(form.amount) || 0;
  // Interest counts only when the type supports it AND the lender toggled it on.
  const interestValue = spec?.supportsInterest && form.interestEnabled ? Number(form.interestAmount) || 0 : 0;
  const totalValue = isScheduled ? amountValue * periodCount : amountValue + interestValue;

  const schedulePreview = useMemo(() => {
    if (!spec || !isScheduled || !form.startAt) return [];
    const start = new Date(form.startAt);
    if (Number.isNaN(start.getTime())) return [];
    return Array.from({ length: Math.min(periodCount, 12) }, (_, index) => ({
      sequence: index + 1,
      dueAt: addPeriods(start, form.frequency, index)
    }));
  }, [spec, isScheduled, form.startAt, form.frequency, periodCount]);

  async function onCreateAgreement() {
    if (!session || !spec || !chosenType) return;
    if (!form.counterpartyEmail.trim() && !form.counterpartyPhone.trim()) {
      setCreateError(`Enter the ${spec.counterpartyLabel.toLowerCase()}'s phone number or Assist email.`);
      return;
    }
    if (!form.counterpartyEmail.trim() && form.counterpartyName.trim().length < 2) {
      setCreateError(`Enter the ${spec.counterpartyLabel.toLowerCase()}'s name when creating a phone-only invite.`);
      return;
    }
    if (!Number.isFinite(amountValue) || amountValue < 1000) {
      setCreateError("Enter an amount of at least ₦1,000.");
      return;
    }
    if (spec.subjectLabel && form.subjectReference.trim().length < 2) {
      setCreateError(`Enter the ${spec.subjectLabel.toLowerCase()}.`);
      return;
    }
    if (isScheduled && !form.startAt) {
      setCreateError("Select the date this agreement starts.");
      return;
    }
    if (!isScheduled && !form.dueAt) {
      setCreateError("Select a due date.");
      return;
    }

    setCreateError(null);
    setMessage(null);
    setIsCreating(true);
    try {
      const created = await proposeP2PAgreement(session.tokens.accessToken, {
        agreementType: chosenType,
        borrowerEmail: form.counterpartyEmail.trim() || undefined,
        borrowerName: form.counterpartyName.trim() || undefined,
        borrowerPhone: form.counterpartyPhone.trim() || undefined,
        borrowerWhatsappOptIn: form.counterpartyPhone.trim() ? form.whatsappOptIn : undefined,
        principalAmount: amountValue,
        interestEnabled: spec.supportsInterest ? form.interestEnabled : undefined,
        interestAmount: interestValue,
        subjectReference: spec.subjectLabel ? form.subjectReference.trim() : undefined,
        depositAmount: spec.supportsDeposit && form.depositAmount ? Number(form.depositAmount) : undefined,
        scheduleFrequency: form.frequency,
        periodCount: isScheduled ? periodCount : undefined,
        startAt: isScheduled ? new Date(form.startAt).toISOString() : undefined,
        purpose: form.purpose.trim() || undefined,
        governingLawCountry: "NG",
        dueAt: isScheduled ? undefined : new Date(form.dueAt).toISOString()
      });
      setCreatedAgreement(created.agreement);
      setCreatedName(form.counterpartyName.trim() || form.counterpartyEmail.trim() || spec.counterpartyLabel);
      setCreatedPhone(form.counterpartyPhone.trim());
      await refreshAgreements();
      setCreateOpen(false);
      setForm(emptyForm);
      setChosenType(null);
    } catch (caught) {
      setCreateError(caught instanceof Error ? caught.message : "Unable to create agreement.");
    } finally {
      setIsCreating(false);
    }
  }

  const summary = useMemo(() => {
    const stats = { owedToMe: 0, iOwe: 0, outstanding: 0, active: 0 };
    for (const agreement of data.agreements) {
      const isObligee = agreement.lenderId === session?.user.id;
      if (isObligee) stats.owedToMe += agreement.outstanding;
      else stats.iOwe += agreement.outstanding;
      stats.outstanding += agreement.outstanding;
      if (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") stats.active += 1;
    }
    return stats;
  }, [data.agreements, session?.user.id]);

  const filtered = useMemo(() => {
    if (filter === "owed-to-me") return data.agreements.filter((a) => a.lenderId === session?.user.id);
    if (filter === "i-owe") return data.agreements.filter((a) => a.lenderId !== session?.user.id);
    if (filter === "active")
      return data.agreements.filter((a) => a.status === "ACTIVE" || a.status === "PROPOSED");
    if (filter === "completed") return data.agreements.filter((a) => a.status === "COMPLETED");
    return data.agreements;
  }, [data.agreements, filter, session?.user.id]);

  const createdWaNumber = toWhatsAppNumber(createdPhone);
  const createdSpec = createdAgreement ? uiSpecFor(createdAgreement.agreementType) : null;
  const createdInviteLink =
    createdAgreement && createdSpec && createdWaNumber.length >= 11
      ? `https://wa.me/${createdWaNumber}?text=${encodeURIComponent(
          `${createdName}, a ${createdSpec.documentTitle.toLowerCase()} has been prepared for you. Total: NGN ${createdAgreement.totalRepayable.toLocaleString()}.\n\nReview and accept here: ${localAppUrl(
            `/agreements/${createdAgreement.id}`
          )}`
        )}`
      : null;

  const createAction = (
    <button className="pp-pill-button primary" onClick={openCreate} type="button">
      + New agreement
    </button>
  );

  return (
    <AppShell
      title="Agreements"
      subtitle="Rent, lending, work, and anything else you've agreed with someone."
      actions={createAction}
    >
      {error ? <p className="form-error">{error}</p> : null}
      {message ? <p className="form-success">{message}</p> : null}

      <div className="lending-summary-grid">
        <div className="lending-summary-card lending-summary-card--feature">
          <span className="lending-summary-eyebrow">Outstanding</span>
          <strong>{naira(summary.outstanding)}</strong>
          <span className="lending-summary-foot">
            {summary.active} active agreement{summary.active === 1 ? "" : "s"}
          </span>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">Owed to you</span>
          <strong>{naira(summary.owedToMe)}</strong>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">You owe</span>
          <strong>{naira(summary.iOwe)}</strong>
        </div>
      </div>

      <div className="pp-section">
        <div className="lending-filter-row">
          <h2 className="pp-section-title" style={{ marginBottom: 0 }}>
            Agreements
          </h2>
          <div className="lending-filter-pills">
            {(
              [
                ["all", "All"],
                ["active", "Active"],
                ["owed-to-me", "Owed to you"],
                ["i-owe", "You owe"],
                ["completed", "Completed"]
              ] as const
            ).map(([key, label]) => (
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
              <p style={{ margin: "8px 0 14px", color: "var(--on-surface-variant)" }}>
                {data.agreements.length === 0
                  ? "Record a tenancy, a loan, contract work, or an installment sale — every payment builds a verified track record."
                  : "Try another filter above."}
              </p>
              {data.agreements.length === 0 ? (
                <button className="pp-pill-button primary" onClick={openCreate} type="button">
                  Create your first agreement
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1px", background: "var(--outline-variant)", borderRadius: "16px", overflow: "hidden" }}>
            {filtered.map((agreement) => {
              const isObligee = agreement.lenderId === session?.user.id;
              const cardSpec = uiSpecFor(agreement.agreementType);
              const tone = statusTone(agreement.status);
              const dueDate = new Date(agreement.dueAt);
              const isOverdue =
                (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
              const outstanding = agreement.outstanding;
              const isBusy = busyAgreementId === agreement.id;
              return (
                <Link
                  href={`/agreements/${agreement.id}`}
                  key={agreement.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "16px 20px",
                    background: "var(--surface-container-lowest)",
                    color: "inherit",
                    textDecoration: "none",
                  }}
                >
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "50%",
                      background: tone.color,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "white",
                      fontSize: "16px",
                      fontWeight: "800",
                      flexShrink: 0,
                    }}
                  >
                    {cardSpec.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "14px", fontWeight: "700", color: "var(--on-surface)", marginBottom: "2px" }}>
                      {cardSpec.label}
                      {agreement.subjectReference ? ` · ${agreement.subjectReference}` : ""}
                    </div>
                    <div style={{ fontSize: "12px", color: isOverdue ? "var(--error)" : "var(--on-surface-variant)" }}>
                      {isOverdue ? "OVERDUE" : tone.label} · {dueDate.toLocaleDateString()}
                    </div>
                  </div>
                  <div style={{ fontSize: "14px", fontWeight: "700", color: "var(--on-surface)", textAlign: "right" }}>
                    {isObligee ? "+" : "−"}₦{outstanding.toLocaleString()}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {createOpen ? (
        <div className="modal-backdrop" onClick={closeCreate} role="presentation">
          <div
            aria-label="Create an agreement"
            aria-modal="true"
            className="modal-card modal-card--wide"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="modal-head">
              <div>
                <span className="modal-eyebrow">{spec ? spec.documentTitle : "New agreement"}</span>
                <h2>{spec ? `${spec.label} agreement` : "What are you agreeing?"}</h2>
              </div>
              <button aria-label="Close" className="modal-close" onClick={closeCreate} type="button">
                ✕
              </button>
            </div>

            {!spec ? (
              // Step 1 — nothing but the choice. Asking for a property address
              // before knowing it's a tenancy is what made the old page a wall.
              <div className="type-picker">
                {AGREEMENT_TYPES.map((option) => (
                  <button className="type-card" key={option.type} onClick={() => pickType(option.type)} type="button">
                    <span className="type-card-icon" aria-hidden="true">
                      {option.icon}
                    </span>
                    <span className="type-card-body">
                      <strong>{option.label}</strong>
                      <small>{option.tagline}</small>
                    </span>
                    <span className="type-card-chevron" aria-hidden="true">
                      →
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              // Step 2 — the essentials only. Everything optional is behind the
              // "More details" disclosure below.
              <form
                className="modal-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  onCreateAgreement();
                }}
              >
                <button className="type-switch" onClick={() => setChosenType(null)} type="button">
                  ← {spec.label} · change
                </button>

                <label className="field">
                  <span className="field-label">{spec.counterpartyLabel} name</span>
                  <input
                    autoFocus
                    className="field-input"
                    onChange={(event) => setForm((prev) => ({ ...prev, counterpartyName: event.target.value }))}
                    placeholder="Full name"
                    value={form.counterpartyName}
                  />
                </label>

                <div className="field-row">
                  <label className="field">
                    <span className="field-label">Phone</span>
                    <input
                      className="field-input"
                      inputMode="tel"
                      onChange={(event) => setForm((prev) => ({ ...prev, counterpartyPhone: event.target.value }))}
                      placeholder="+234..."
                      value={form.counterpartyPhone}
                    />
                  </label>
                  <label className="field">
                    <span className="field-label">
                      Assist email <span className="field-optional">optional</span>
                    </span>
                    <input
                      className="field-input"
                      onBlur={onLookupBorrower}
                      onChange={(event) => {
                        setForm((prev) => ({ ...prev, counterpartyEmail: event.target.value }));
                        setBorrowerLookup(null);
                      }}
                      placeholder="name@assist.local"
                      value={form.counterpartyEmail}
                    />
                  </label>
                </div>

                {borrowerLookup && chosenType && (chosenType === "LENDING" || chosenType === "RENT" || chosenType === "SERVICE" || chosenType === "INSTALLMENT" || chosenType === "SALARY_ADVANCE") && (
                  <div className="pp-card" style={{ marginTop: "12px", padding: "12px", background: "var(--surface-container)", border: "1px solid var(--outline)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "8px" }}>
                      <div>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "var(--on-surface-variant)", textTransform: "uppercase" }}>
                          {chosenType === "RENT" ? "Tenant Trust Profile" :
                           chosenType === "SERVICE" ? "Contractor Trust Profile" :
                           chosenType === "INSTALLMENT" ? "Buyer Trust Profile" :
                           chosenType === "SALARY_ADVANCE" ? "Employee Trust Profile" :
                           "Borrower Trust Profile"}
                        </div>
                        <div style={{ fontSize: "13px", fontWeight: 700, color: "var(--on-surface)", marginTop: "2px" }}>{borrowerLookup.borrowerName}</div>
                      </div>
                      <span style={{
                        fontSize: "11px",
                        fontWeight: 800,
                        padding: "4px 8px",
                        borderRadius: "4px",
                        background: (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 85 ? "#d4f3dd" : (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 70 ? "#ffeab3" : "#ffe1de",
                        color: (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 85 ? "#1f8a3f" : (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 70 ? "#9a6400" : "#c8322c"
                      }}>
                        {(borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 85 ? "🟢 LOW RISK" : (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 70 ? "🟡 MED RISK" : "🔴 HIGH RISK"}
                      </span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", fontSize: "12px", marginBottom: "8px" }}>
                      <div>
                        <span style={{ color: "var(--on-surface-variant)", fontSize: "11px" }}>Trust Tier</span>
                        <div style={{ fontWeight: 700, color: "var(--on-surface)" }}>{borrowerLookup.financialTrustTier}</div>
                      </div>
                      <div>
                        <span style={{ color: "var(--on-surface-variant)", fontSize: "11px" }}>Score</span>
                        <div style={{ fontWeight: 700, color: "var(--on-surface)" }}>{borrowerLookup.assistScore}</div>
                      </div>
                      <div>
                        <span style={{ color: "var(--on-surface-variant)", fontSize: "11px" }}>{borrowerLookup.metric || "On-time Rate"}</span>
                        <div style={{ fontWeight: 700, color: "var(--on-surface)" }}>{borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0}%</div>
                      </div>
                      <div>
                        <span style={{ color: "var(--on-surface-variant)", fontSize: "11px" }}>
                          {chosenType === "RENT" ? "Tenancies" :
                           chosenType === "SERVICE" ? "Services" :
                           chosenType === "INSTALLMENT" ? "Installments" :
                           chosenType === "SALARY_ADVANCE" ? "Advances" :
                           "Agreements"}
                        </span>
                        <div style={{ fontWeight: 700, color: "var(--on-surface)" }}>
                          {chosenType === "RENT" ? `${borrowerLookup.completedTenancies}/${borrowerLookup.totalTenancies}` :
                           chosenType === "SERVICE" ? `${borrowerLookup.completedServices}/${borrowerLookup.totalServices}` :
                           chosenType === "INSTALLMENT" ? `${borrowerLookup.completedInstallments}/${borrowerLookup.totalInstallments}` :
                           chosenType === "SALARY_ADVANCE" ? `${borrowerLookup.completedAdvances}/${borrowerLookup.totalAdvances}` :
                           `${borrowerLookup.completedAgreements}/${borrowerLookup.totalAgreements}`}
                        </div>
                      </div>
                    </div>

                    {((chosenType === "RENT" && borrowerLookup.evictionHistory) ||
                      (chosenType === "SERVICE" && borrowerLookup.disputedServices) ||
                      (chosenType === "INSTALLMENT" && borrowerLookup.defaultedInstallments) ||
                      (chosenType === "SALARY_ADVANCE" && borrowerLookup.defaultedAdvances) ||
                      (chosenType === "LENDING" && borrowerLookup.defaultedAgreementsCount)) && (
                      <div style={{ fontSize: "12px", color: "#c8322c", marginBottom: "8px", padding: "6px 8px", background: "#ffe1de", borderRadius: "4px" }}>
                        ⚠
                        {chosenType === "RENT" && borrowerLookup.evictionHistory ? ` ${borrowerLookup.evictionHistory} eviction${borrowerLookup.evictionHistory > 1 ? "s" : ""}` :
                         chosenType === "SERVICE" && borrowerLookup.disputedServices ? ` ${borrowerLookup.disputedServices} disputed service${borrowerLookup.disputedServices > 1 ? "s" : ""}` :
                         chosenType === "INSTALLMENT" && borrowerLookup.defaultedInstallments ? ` ${borrowerLookup.defaultedInstallments} defaulted installment${borrowerLookup.defaultedInstallments > 1 ? "s" : ""}` :
                         chosenType === "SALARY_ADVANCE" && borrowerLookup.defaultedAdvances ? ` ${borrowerLookup.defaultedAdvances} unpaid advance${borrowerLookup.defaultedAdvances > 1 ? "s" : ""}` :
                         ` ${borrowerLookup.defaultedAgreementsCount} defaulted agreement${borrowerLookup.defaultedAgreementsCount > 1 ? "s" : ""}`}
                      </div>
                    )}
                  </div>
                )}

                {spec.subjectLabel ? (
                  <label className="field">
                    <span className="field-label">{spec.subjectLabel}</span>
                    <input
                      className="field-input"
                      onChange={(event) => setForm((prev) => ({ ...prev, subjectReference: event.target.value }))}
                      placeholder={spec.subjectPlaceholder}
                      value={form.subjectReference}
                    />
                  </label>
                ) : null}

                <div className="field-row">
                  <label className="field">
                    <span className="field-label">{spec.amountLabel} (₦)</span>
                    <input
                      className="field-input"
                      inputMode="numeric"
                      onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))}
                      placeholder="200000"
                      value={form.amount}
                    />
                    <span className="field-hint">{spec.amountHint}</span>
                  </label>
                  {isScheduled ? (
                    <label className="field">
                      <span className="field-label">
                        Number of {PERIOD_NOUNS[form.frequency]}s
                      </span>
                      <input
                        className="field-input"
                        inputMode="numeric"
                        onChange={(event) => setForm((prev) => ({ ...prev, periodCount: event.target.value }))}
                        placeholder="2"
                        value={form.periodCount}
                      />
                    </label>
                  ) : null}
                </div>

                {/* Interest is opt-in, like a group's admin fee — plenty of
                    lending between people who trust each other charges nothing,
                    and a zero-filled box invites a number no one discussed. */}
                {!isScheduled && spec.supportsInterest ? (
                  <>
                    <div className="toggle-field">
                      <div className="toggle-field-copy">
                        <span className="field-label">Charge interest</span>
                        <span className="field-hint">Add a fee on top of the principal. Leave off for an interest-free loan.</span>
                      </div>
                      <button
                        aria-checked={form.interestEnabled}
                        aria-label="Charge interest"
                        className={`toggle-switch${form.interestEnabled ? " on" : ""}`}
                        onClick={() => setForm((prev) => ({ ...prev, interestEnabled: !prev.interestEnabled }))}
                        role="switch"
                        type="button"
                      >
                        <span className="toggle-knob" />
                      </button>
                    </div>
                    {form.interestEnabled ? (
                      <label className="field">
                        <span className="field-label">Interest / fee (₦)</span>
                        <input
                          autoFocus
                          className="field-input"
                          inputMode="numeric"
                          onChange={(event) => setForm((prev) => ({ ...prev, interestAmount: event.target.value }))}
                          placeholder="5000"
                          value={form.interestAmount}
                        />
                      </label>
                    ) : null}
                  </>
                ) : null}

                {spec.allowedFrequencies.length > 1 ? (
                  <div className="field">
                    <span className="field-label">Paid</span>
                    <div className="segmented" role="group">
                      {spec.allowedFrequencies.map((frequency) => (
                        <button
                          aria-pressed={form.frequency === frequency}
                          className={`segmented-option${form.frequency === frequency ? " active" : ""}`}
                          key={frequency}
                          onClick={() => setForm((prev) => ({ ...prev, frequency }))}
                          type="button"
                        >
                          {FREQUENCY_LABELS[frequency]}
                        </button>
                      ))}
                    </div>
                    {chosenType === "RENT" && form.frequency === "ANNUAL" ? (
                      <span className="field-hint">Rent for each year falls due at the start of that year.</span>
                    ) : null}
                  </div>
                ) : null}

                <label className="field">
                  <span className="field-label">{isScheduled ? "Starts on" : "Due date"}</span>
                  <input
                    className="field-input"
                    onChange={(event) =>
                      setForm((prev) =>
                        isScheduled ? { ...prev, startAt: event.target.value } : { ...prev, dueAt: event.target.value }
                      )
                    }
                    type="date"
                    value={isScheduled ? form.startAt : form.dueAt}
                  />
                </label>

                {/* Progressive disclosure: the optional fields stay folded away
                    until asked for, so the default form is short enough to read. */}
                <button
                  aria-expanded={showDetails}
                  className="disclosure-toggle"
                  onClick={() => setShowDetails((prev) => !prev)}
                  type="button"
                >
                  <span>More details</span>
                  <span aria-hidden="true">{showDetails ? "▴" : "▾"}</span>
                </button>

                {showDetails ? (
                  <div className="disclosure-panel">
                    {spec.supportsDeposit ? (
                      <label className="field">
                        <span className="field-label">
                          {chosenType === "RENT" ? "Security deposit (caution fee)" : "Deposit paid"} (₦){" "}
                          <span className="field-optional">optional</span>
                        </span>
                        <input
                          className="field-input"
                          inputMode="numeric"
                          onChange={(event) => setForm((prev) => ({ ...prev, depositAmount: event.target.value }))}
                          value={form.depositAmount}
                        />
                        <span className="field-hint">
                          {chosenType === "RENT"
                            ? "Refundable caution fee held by the landlord against damage or unpaid rent, returned at the end of the tenancy. Recorded as evidence — Assist never holds or moves it."
                            : "Amount already paid up front toward the price. Recorded as evidence — Assist never holds or moves it."}
                        </span>
                      </label>
                    ) : null}

                    <label className="field">
                      <span className="field-label">
                        Notes <span className="field-optional">optional</span>
                      </span>
                      <textarea
                        className="field-input"
                        onChange={(event) => setForm((prev) => ({ ...prev, purpose: event.target.value }))}
                        placeholder="Anything else the parties agreed"
                        rows={3}
                        value={form.purpose}
                      />
                    </label>

                    <div className="toggle-field">
                      <div className="toggle-field-copy">
                        <span className="field-label">WhatsApp invite</span>
                        <span className="field-hint">Prepare a message to send after creating.</span>
                      </div>
                      <button
                        aria-checked={form.whatsappOptIn}
                        aria-label="WhatsApp invite"
                        className={`toggle-switch${form.whatsappOptIn ? " on" : ""}`}
                        disabled={!form.counterpartyPhone.trim()}
                        onClick={() => setForm((prev) => ({ ...prev, whatsappOptIn: !prev.whatsappOptIn }))}
                        role="switch"
                        type="button"
                      >
                        <span className="toggle-knob" />
                      </button>
                    </div>

                    {chosenType === "LENDING" ? (
                      <div className="toggle-field">
                        <div className="toggle-field-copy">
                          <span className="field-label">Require direct debit</span>
                          <span className="field-hint">Borrower must link their bank account before you disburse funds.</span>
                        </div>
                        <button
                          aria-checked={form.requireDirectDebit}
                          aria-label="Require direct debit"
                          className={`toggle-switch${form.requireDirectDebit ? " on" : ""}`}
                          onClick={() => setForm((prev) => ({ ...prev, requireDirectDebit: !prev.requireDirectDebit }))}
                          role="switch"
                          type="button"
                        >
                          <span className="toggle-knob" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {amountValue > 0 ? (
                  <div className="agreement-summary-strip">
                    <div>
                      <span>Total</span>
                      <strong>{naira(totalValue)}</strong>
                    </div>
                    {isScheduled ? (
                      <div>
                        <span>Schedule</span>
                        <strong>
                          {naira(amountValue)} × {periodCount} {PERIOD_NOUNS[form.frequency]}
                          {periodCount === 1 ? "" : "s"}
                        </strong>
                      </div>
                    ) : null}
                    {schedulePreview.length > 1 ? (
                      <div className="agreement-summary-schedule">
                        <span>First payments due</span>
                        <strong>
                          {schedulePreview
                            .slice(0, 3)
                            .map((period) => period.dueAt.toLocaleDateString())
                            .join(" · ")}
                          {periodCount > 3 ? " …" : ""}
                        </strong>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {createError ? (
                  <p className="form-error" style={{ margin: 0 }}>
                    {createError}
                  </p>
                ) : null}

                <p className="modal-foot-note">
                  {spec.disbursesOnAcceptance
                    ? `${naira(amountValue)} moves from your wallet to the borrower once they accept.`
                    : `No money moves on acceptance. Assist records the agreement and tracks payments against it.`}
                </p>

                <div className="modal-actions">
                  <button className="ghost-button" disabled={isCreating} onClick={closeCreate} type="button">
                    Cancel
                  </button>
                  <button className="pp-pill-button primary" disabled={isCreating} type="submit">
                    {isCreating ? "Creating…" : `Generate ${spec.documentTitle.toLowerCase()}`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {createdAgreement && createdSpec ? (
        <div className="success-modal-backdrop" role="presentation">
          <section aria-modal="true" className="trade-success-panel success-modal-card" role="dialog">
            <div className="trade-success-mark">✓</div>
            <div className="trade-success-copy">
              <span className="trade-card-kicker">{createdSpec.documentTitle} created</span>
              <h2>Your agreement is ready</h2>
              <p>
                Share the review link with the {createdSpec.obligorLabel.toLowerCase()}. First-timers can create their
                Assist account while accepting; existing users will be asked to sign in.
              </p>
            </div>
            <div className="trade-success-grid">
              <div>
                <span>{createdSpec.obligorLabel}</span>
                <strong>{createdName}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>{naira(createdAgreement.totalRepayable)}</strong>
              </div>
              <div>
                <span>{createdAgreement.scheduleFrequency === "ONE_OFF" ? "Due" : "Ends"}</span>
                <strong>{new Date(createdAgreement.dueAt).toLocaleDateString()}</strong>
              </div>
            </div>
            <div className="trade-success-actions">
              <Link
                className="pp-pill-button primary"
                href={`/agreements/${createdAgreement.id}`}
                style={{ textDecoration: "none" }}
                target="_blank"
              >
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

      {payFor ? (
        (() => {
          const paySpec = uiSpecFor(payFor.agreementType);
          const reported = payMethod !== "WALLET";
          return (
            <div className="modal-backdrop" onClick={() => setPayFor(null)} role="presentation">
              <div
                aria-label="Make a payment"
                aria-modal="true"
                className="modal-card"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
              >
                <div className="modal-head">
                  <div>
                    <span className="modal-eyebrow">{paySpec.documentTitle}</span>
                    <h2>Make a payment</h2>
                  </div>
                  <button aria-label="Close" className="modal-close" onClick={() => setPayFor(null)} type="button">
                    ✕
                  </button>
                </div>
                <form
                  className="modal-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    onSubmitPayment();
                  }}
                >
                  <label className="field">
                    <span className="field-label">Amount (₦)</span>
                    <input
                      autoFocus
                      className="field-input"
                      inputMode="numeric"
                      onChange={(event) => setPayAmount(event.target.value)}
                      value={payAmount}
                    />
                    <span className="field-hint">₦{payFor.outstanding.toLocaleString()} outstanding.</span>
                  </label>

                  <div className="field">
                    <span className="field-label">How did you pay?</span>
                    <div className="pay-method-list">
                      {(
                        [
                          ["WALLET", "Through Assist wallet", "Moves money now and settles instantly."],
                          ["BANK_TRANSFER", "Bank transfer (outside Assist)", "You paid their bank directly. We record it."],
                          ["CASH", "Cash (outside Assist)", "You paid in cash. We record it."]
                        ] as const
                      ).map(([value, label, hint]) => (
                        <button
                          className={`pay-method-option${payMethod === value ? " active" : ""}`}
                          key={value}
                          onClick={() => setPayMethod(value)}
                          type="button"
                        >
                          <span className={`pay-method-radio${payMethod === value ? " on" : ""}`} aria-hidden="true" />
                          <span className="pay-method-copy">
                            <strong>{label}</strong>
                            <small>{hint}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {reported ? (
                    <>
                      <label className="field">
                        <span className="field-label">
                          Payment reference <span className="field-optional">optional</span>
                        </span>
                        <input
                          className="field-input"
                          onChange={(event) => setPayReference(event.target.value)}
                          placeholder="e.g. bank transfer ref or teller number"
                          value={payReference}
                        />
                      </label>
                      <p className="modal-foot-note">
                        This records your payment and creates a receipt. The {paySpec.obligeeLabel.toLowerCase()} confirms
                        it before it counts toward your trust record — you can send them the receipt to confirm.
                      </p>
                    </>
                  ) : (
                    <p className="modal-foot-note">
                      ₦{(Number(payAmount) || 0).toLocaleString()} moves from your Assist wallet to the{" "}
                      {paySpec.obligeeLabel.toLowerCase()} and settles immediately.
                    </p>
                  )}

                  {payError ? (
                    <p className="form-error" style={{ margin: 0 }}>
                      {payError}
                    </p>
                  ) : null}

                  <div className="modal-actions">
                    <button className="ghost-button" disabled={isPaying} onClick={() => setPayFor(null)} type="button">
                      Cancel
                    </button>
                    <button className="pp-pill-button primary" disabled={isPaying} type="submit">
                      {isPaying ? "Recording…" : reported ? "Record payment" : "Pay now"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()
      ) : null}

      {receipt ? (
        (() => {
          const rSpec = uiSpecFor(receipt.agreement.agreementType);
          const isWitnessed = receipt.repayment.confirmation === "WITNESSED";
          const shareLink = buildReceiptShareLink(receipt, rSpec.documentTitle);
          return (
            <div className="success-modal-backdrop" role="presentation">
              <section aria-modal="true" className="receipt-card success-modal-card" role="dialog">
                <div className="receipt-head">
                  <span className="receipt-badge">✓ Paid via Assist</span>
                  <span className="receipt-number">{receipt.repayment.receiptNumber}</span>
                </div>
                <div className="receipt-amount">
                  <span>Amount paid</span>
                  <strong>₦{receipt.repayment.amount.toLocaleString()}</strong>
                </div>
                <dl className="receipt-rows">
                  <div>
                    <dt>For</dt>
                    <dd>
                      {rSpec.documentTitle}
                      {receipt.agreement.subjectReference ? ` · ${receipt.agreement.subjectReference}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Method</dt>
                    <dd>{payMethodLabel(receipt.repayment.method)}</dd>
                  </div>
                  <div>
                    <dt>Date</dt>
                    <dd>{new Date(receipt.repayment.paidAt).toLocaleDateString()}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{isWitnessed ? "Settled" : "Awaiting confirmation"}</dd>
                  </div>
                </dl>
                {!isWitnessed ? (
                  <p className="receipt-note">
                    Send this receipt to the {rSpec.obligeeLabel.toLowerCase()}. When they confirm, it counts toward your
                    verified payment history.
                  </p>
                ) : null}
                <div className="trade-success-actions">
                  <a className="pp-pill-button primary" href={shareLink} rel="noopener noreferrer" target="_blank">
                    Send receipt on WhatsApp
                  </a>
                  <button className="pp-pill-button" onClick={() => setReceipt(null)} type="button">
                    Done
                  </button>
                </div>
              </section>
            </div>
          );
        })()
      ) : null}
    </AppShell>
  );
}
