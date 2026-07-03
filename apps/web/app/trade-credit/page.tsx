"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type {
  PublicTradeCreditAgreement,
  TradeCreditAgreementsMineListResponse,
  TradeCreditBuyerLookupResponse
} from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import { listMyTradeCreditAgreements, lookupTradeCreditBuyer, proposeTradeCreditAgreement } from "../lib/api";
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
  const searchParams = useSearchParams();
  const [data, setData] = useState<TradeCreditAgreementsMineListResponse>({ agreements: [] });
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const accountType = accountTypeFromRole(session?.user.role);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [goodsDescription, setGoodsDescription] = useState("");
  const [creditAmount, setCreditAmount] = useState("50000");
  const [dueDays, setDueDays] = useState("30");
  const [buyerWhatsappOptIn, setBuyerWhatsappOptIn] = useState(false);
  const [lookup, setLookup] = useState<TradeCreditBuyerLookupResponse | null>(null);
  const [createdAgreement, setCreatedAgreement] = useState<PublicTradeCreditAgreement | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (!session || accountType === "COOPERATIVE") return;
    listMyTradeCreditAgreements(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load."));
  }, [session, accountType]);

  // Prefill the propose form when handed off from the Send Invoice flow
  // (a partial payment → trade credit for the outstanding balance).
  useEffect(() => {
    if (searchParams.get("action") !== "propose") return;
    const phone = searchParams.get("prefillPhone");
    const amount = searchParams.get("prefillAmount");
    const desc = searchParams.get("prefillDesc");
    if (phone) setBuyerPhone(phone);
    if (amount && Number(amount) > 0) setCreditAmount(amount);
    if (desc) setGoodsDescription(desc);
    if (phone) setBuyerWhatsappOptIn(true);
  }, [searchParams]);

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

  async function refreshAgreements() {
    if (!session) return;
    setData(await listMyTradeCreditAgreements(session.tokens.accessToken));
  }

  async function onLookupBuyer() {
    if (!session || !buyerEmail.trim()) return;
    setError(null);
    setIsLookingUp(true);
    try {
      setLookup(await lookupTradeCreditBuyer(session.tokens.accessToken, buyerEmail.trim()));
    } catch (caught) {
      setLookup(null);
      setError(caught instanceof Error ? caught.message : "Unable to look up buyer.");
    } finally {
      setIsLookingUp(false);
    }
  }

  async function onCreateAgreement() {
    if (!session) return;
    const amount = Number(creditAmount);
    const days = Number(dueDays);
    if (!buyerEmail.trim() || !goodsDescription.trim() || !Number.isFinite(amount) || amount < 1000) {
      setError("Enter buyer email, goods description, and a credit amount of at least NGN 1,000.");
      return;
    }
    if (!Number.isFinite(days) || days < 1) {
      setError("Enter a repayment window of at least 1 day.");
      return;
    }

    const dueAt = new Date();
    dueAt.setDate(dueAt.getDate() + days);
    setError(null);
    setIsCreating(true);
    try {
      const created = await proposeTradeCreditAgreement(session.tokens.accessToken, {
        buyerEmail: buyerEmail.trim(),
        buyerPhone: buyerPhone.trim() || undefined,
        buyerWhatsappOptIn: buyerPhone.trim() ? buyerWhatsappOptIn : undefined,
        creditAmount: amount,
        dueAt: dueAt.toISOString(),
        goodsDescription: goodsDescription.trim()
      });
      setCreatedAgreement(created.agreement);
      await refreshAgreements();
      setGoodsDescription("");
      setCreditAmount("50000");
      setDueDays("30");
      setBuyerPhone("");
      setBuyerWhatsappOptIn(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create agreement.");
    } finally {
      setIsCreating(false);
    }
  }

  if (accountType === "COOPERATIVE") {
    return (
      <AppShell title="Trade Credit" subtitle="">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">▤</div>
          <div>
            <h3 style={{ margin: 0 }}>Trade credit is for business and individual accounts</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              Cooperatives run community lending through{" "}
              <Link href="/groups" style={{ color: "var(--primary)", fontWeight: 700 }}>Contribution Circles</Link>
              {" and "}
              <Link href="/cooperatives" style={{ color: "var(--primary)", fontWeight: 700 }}>Cooperatives</Link>.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  // Only businesses issue trade credit; individuals appear as buyers.
  const proposeAction =
    accountType === "BUSINESS" ? (
      <Link className="pp-pill-button primary" href="#trade-create" style={{ textDecoration: "none" }}>
        + Issue trade credit
      </Link>
    ) : undefined;

  return (
    <AppShell
      title="Trade Credit"
      subtitle={
        accountType === "BUSINESS"
          ? "Goods supplied on credit, evaluated against the buyer's Assist Trust Score."
          : "Goods you've bought on credit — repay before the due date to grow your ATS."
      }
      actions={proposeAction}
    >
      {error ? <p className="form-error">{error}</p> : null}

      {accountType === "BUSINESS" ? (
        <section className="trade-create-layout" id="trade-create">
          <div className="trade-create-main">
            <div className="trade-step-header">
              <span>Create agreement</span>
              <span>Scope of sale and repayment</span>
            </div>

            <div className="trade-form-card trade-form-card--accent">
              <div className="trade-card-kicker">Customer details</div>
              <label className="form-label" htmlFor="tc-buyer-email">Legal entity or buyer email</label>
              <div className="trade-lookup-row">
                <input
                  id="tc-buyer-email"
                  onBlur={onLookupBuyer}
                  onChange={(event) => {
                    setBuyerEmail(event.target.value);
                    setLookup(null);
                  }}
                  placeholder="buyer@assist.local"
                  value={buyerEmail}
                />
                <button className="pp-pill-button" disabled={isLookingUp || !buyerEmail.trim()} onClick={onLookupBuyer} type="button">
                  {isLookingUp ? "Checking..." : "Lookup"}
                </button>
              </div>

              <div className="form-row">
                <label>
                  <span>Credit amount</span>
                  <input
                    inputMode="numeric"
                    onChange={(event) => setCreditAmount(event.target.value)}
                    value={creditAmount}
                  />
                </label>
                <label>
                  <span>Repayment period</span>
                  <select onChange={(event) => setDueDays(event.target.value)} value={dueDays}>
                    <option value="7">7 days</option>
                    <option value="14">14 days</option>
                    <option value="30">30 days</option>
                    <option value="45">45 days</option>
                    <option value="60">60 days</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="trade-form-card trade-form-card--soft">
              <div className="trade-card-kicker">Repayment terms</div>
              <label className="form-label" htmlFor="tc-goods">Goods and invoice details</label>
              <textarea
                id="tc-goods"
                onChange={(event) => setGoodsDescription(event.target.value)}
                placeholder="Rice supply, invoice INV-2047, delivery batch 2"
                rows={3}
                value={goodsDescription}
              />
              <div className="trade-rate-row">
                <span>Platform risk fee estimate</span>
                <strong>2.5%</strong>
                <small>Estimate</small>
              </div>
              <div className="trade-toggle-grid">
                <label className="trade-toggle-card">
                  <span>
                    <strong>WhatsApp invite</strong>
                    <small>Send buyer agreement notice</small>
                  </span>
                  <input
                    checked={buyerWhatsappOptIn}
                    disabled={!buyerPhone.trim()}
                    onChange={(event) => setBuyerWhatsappOptIn(event.target.checked)}
                    type="checkbox"
                  />
                </label>
                <label className="trade-toggle-card">
                  <span>
                    <strong>Buyer phone</strong>
                    <small>Optional notification channel</small>
                  </span>
                  <input
                    onChange={(event) => setBuyerPhone(event.target.value)}
                    placeholder="+234..."
                    value={buyerPhone}
                  />
                </label>
              </div>
            </div>
          </div>

          <aside className="trade-create-side">
            <div className="trade-trust-card">
              <span className="trade-card-kicker">Assist entity</span>
              <strong>{lookup?.buyerName ?? "Buyer trust profile"}</strong>
              <small>{lookup ? lookup.verificationLevel : "Lookup a buyer to view verification"}</small>
              <div className="trade-score-bars" aria-label="Trust level">
                {[0, 1, 2, 3, 4].map((bar) => (
                  <span
                    className={lookup && bar < Math.max(1, Math.round((lookup.assistScore / 100) * 5)) ? "active" : ""}
                    key={bar}
                  />
                ))}
              </div>
            </div>

            <div className="trade-supplier-card">
              <span>Verified supplier</span>
              <strong>{session?.user.firstName || "Assist NG"} {session?.user.lastName || "Business"}</strong>
              <small>Agreement generated under Assist NG trade-credit rules.</small>
            </div>

            <div className="trade-risk-card">
              <div>
                <span className="trade-card-kicker">Risk projection</span>
                <strong>{lookup ? `${lookup.assistScore}/100 Trust Score` : "Pending lookup"}</strong>
              </div>
              <p>
                This agreement records buyer acceptance, due date, repayment history, and default outcome in the Trust Score ledger.
              </p>
            </div>
          </aside>

          <div className="trade-create-footer">
            <label className="trade-consent">
              <input type="checkbox" checked readOnly />
              <span>Agreement acceptance will be captured before this trade credit becomes active.</span>
            </label>
            <button className="pp-pill-button" type="button">Save draft</button>
            <button className="pp-pill-button primary" disabled={isCreating} onClick={onCreateAgreement} type="button">
              {isCreating ? "Creating..." : "Generate and send agreement"}
            </button>
          </div>
        </section>
      ) : null}

      {createdAgreement ? (
        <section className="trade-success-panel">
          <div className="trade-success-mark">✓</div>
          <div className="trade-success-copy">
            <span className="trade-card-kicker">Agreement executed</span>
            <h2>Trade agreement generated successfully</h2>
            <p>
              The agreement is recorded in the Assist NG ledger and is awaiting buyer acceptance before becoming active.
            </p>
          </div>
          <div className="trade-success-grid">
            <div>
              <span>Status</span>
              <strong>{createdAgreement.status}</strong>
            </div>
            <div>
              <span>Ledger reference</span>
              <strong>{createdAgreement.id.slice(0, 8).toUpperCase()}</strong>
            </div>
            <div>
              <span>Due date</span>
              <strong>{new Date(createdAgreement.dueAt).toLocaleDateString()}</strong>
            </div>
          </div>
          <div className="trade-signatory-grid">
            <div>
              <span>Supplier</span>
              <strong>{session?.user.firstName || "Assist NG"} {session?.user.lastName || "Business"}</strong>
              <small>Signed</small>
            </div>
            <div>
              <span>Buyer</span>
              <strong>{lookup?.buyerName ?? buyerEmail}</strong>
              <small>Pending acceptance</small>
            </div>
          </div>
          <div className="trade-success-actions">
            <button className="pp-pill-button primary" type="button">View agreement PDF</button>
            <button className="pp-pill-button" type="button" onClick={() => setCreatedAgreement(null)}>
              Return to trade credit
            </button>
          </div>
        </section>
      ) : null}

      {accountType === "BUSINESS" ? (
        <section className="trade-invoice-review">
          <div className="trade-invoice-main">
            <div className="trade-step-header">
              <span>Review digital invoice</span>
              <span>Verification pending customer confirmation</span>
            </div>
            <div className="trade-invoice-preview">
              <div className="trade-invoice-scan">
                <div className="trade-scan-line short" />
                <div className="trade-scan-line" />
                <div className="trade-scan-paper">
                  <span>Invoice</span>
                  <strong>Trade goods delivery</strong>
                  <small>Supplier stamp and buyer details captured</small>
                </div>
              </div>
            </div>
          </div>
          <aside className="trade-invoice-side">
            <div className="trade-risk-card">
              <span className="trade-card-kicker">Trust tier</span>
              <strong>{lookup ? `${lookup.assistScore}/100` : "Pending buyer lookup"}</strong>
              <p>Invoice value, buyer profile, and repayment window are reviewed before the agreement is sent.</p>
            </div>
            <div className="trade-invoice-breakdown">
              <span>Parsed invoice amount</span>
              <strong>NGN {Number(creditAmount || 0).toLocaleString()}</strong>
              <small>Outstanding balance will update after buyer repayments.</small>
            </div>
            <button className="pp-pill-button primary" type="button" onClick={onCreateAgreement} disabled={isCreating}>
              Generate and send invoice
            </button>
            <button className="pp-pill-button" type="button">Edit details</button>
          </aside>
        </section>
      ) : null}

      <div className="lending-summary-grid">
        <div className="lending-summary-card lending-summary-card--feature">
          <span className="lending-summary-eyebrow">Outstanding</span>
          <strong>₦{stats.outstanding.toLocaleString()}</strong>
          <span className="lending-summary-foot">{stats.active} active agreement{stats.active === 1 ? "" : "s"}</span>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">{accountType === "BUSINESS" ? "Receivable" : "You supplied"}</span>
          <strong>₦{stats.receivable.toLocaleString()}</strong>
        </div>
        <div className="lending-summary-card">
          <span className="lending-summary-eyebrow">{accountType === "BUSINESS" ? "Payable" : "You owe"}</span>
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
