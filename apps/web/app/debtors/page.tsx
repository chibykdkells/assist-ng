"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { TradeCreditAgreementsMineListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import { listMyTradeCreditAgreements } from "../lib/api";
import { useSession } from "../lib/session";

type Agreement = TradeCreditAgreementsMineListResponse["agreements"][number];

type Debtor = {
  buyerId: string;
  name: string;
  phone: string | null;
  outstanding: number;
  overdueAmount: number;
  daysOverdue: number;
  count: number;
  goodsSummary: string;
  nextDueAt: Date;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const naira = (value: number) => `₦${Math.round(value).toLocaleString()}`;

// Money owed TO the business: open agreements where the current user is NOT the
// buyer (so it works for the owner and for branch staff, whose agreements are
// owned by the business, not them).
function groupDebtors(agreements: Agreement[], currentUserId: string): Debtor[] {
  const now = Date.now();
  const byBuyer = new Map<string, Agreement[]>();
  for (const agreement of agreements) {
    const owed = agreement.creditAmount - agreement.repaidTotal;
    const isReceivable =
      agreement.buyerId !== currentUserId &&
      !agreement.pendingApproval &&
      (agreement.status === "ACTIVE" || agreement.status === "DEFAULTED" || agreement.status === "PROPOSED") &&
      owed > 0;
    if (!isReceivable) continue;
    const list = byBuyer.get(agreement.buyerId);
    if (list) list.push(agreement);
    else byBuyer.set(agreement.buyerId, [agreement]);
  }

  const debtors: Debtor[] = [];
  for (const [buyerId, list] of byBuyer) {
    let outstanding = 0;
    let overdueAmount = 0;
    let daysOverdue = 0;
    let nextDueAt = new Date(list[0].dueAt);
    let phone: string | null = null;
    const goods: string[] = [];
    for (const agreement of list) {
      const owed = agreement.creditAmount - agreement.repaidTotal;
      outstanding += owed;
      const dueAt = new Date(agreement.dueAt);
      if (dueAt.getTime() < now) {
        overdueAmount += owed;
        daysOverdue = Math.max(daysOverdue, Math.floor((now - dueAt.getTime()) / DAY_MS));
      }
      if (dueAt < nextDueAt) nextDueAt = dueAt;
      if (agreement.buyerPhone) phone = agreement.buyerPhone;
      if (agreement.goodsDescription) goods.push(agreement.goodsDescription);
    }
    debtors.push({
      buyerId,
      name: list[0].buyerName?.trim() || "Customer",
      phone,
      outstanding,
      overdueAmount,
      daysOverdue,
      count: list.length,
      goodsSummary: goods.length <= 1 ? goods[0] ?? "goods on credit" : `${goods[0]} +${goods.length - 1} more`,
      nextDueAt
    });
  }
  return debtors.sort((a, b) =>
    b.overdueAmount !== a.overdueAmount ? b.overdueAmount - a.overdueAmount : b.outstanding - a.outstanding
  );
}

function whatsappLink(debtor: Debtor): string {
  const digits = (debtor.phone ?? "").replace(/\D/g, "");
  const num = digits.startsWith("0") ? `234${digits.slice(1)}` : digits;
  const dueText =
    debtor.daysOverdue > 0
      ? `is now ${debtor.daysOverdue} day${debtor.daysOverdue === 1 ? "" : "s"} overdue`
      : `is due on ${debtor.nextDueAt.toLocaleDateString()}`;
  const first = debtor.name.split(" ")[0] || debtor.name;
  const text =
    `Hello ${first}, a friendly payment reminder. Your outstanding balance of ${naira(debtor.outstanding)} for ${debtor.goodsSummary} ${dueText}. ` +
    `Kindly settle it when you can. Thank you. — Sent via Assist`;
  return num.length >= 11 ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export default function DebtorsPage() {
  const { session } = useSession();
  const isBusiness = accountTypeFromRole(session?.user.role) === "BUSINESS";
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "overdue">("all");

  const reload = useCallback(async () => {
    if (!session) return;
    try {
      const data = await listMyTradeCreditAgreements(session.tokens.accessToken);
      setAgreements(data.agreements);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load debtors.");
    }
  }, [session]);

  useEffect(() => {
    reload();
  }, [reload]);

  const debtors = useMemo(() => groupDebtors(agreements, session?.user.id ?? ""), [agreements, session?.user.id]);
  const totals = debtors.reduce(
    (acc, d) => ({ outstanding: acc.outstanding + d.outstanding, overdue: acc.overdue + d.overdueAmount }),
    { outstanding: 0, overdue: 0 }
  );
  const overdueCount = debtors.filter((d) => d.daysOverdue > 0).length;
  const visible = filter === "overdue" ? debtors.filter((d) => d.daysOverdue > 0) : debtors;

  if (!isBusiness) {
    return (
      <AppShell title="Debtors" subtitle="">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">💸</div>
          <div>
            <h3 style={{ margin: 0 }}>The debtor book is for business accounts</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>Issue trade credit to start tracking who owes you.</p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Debtors" subtitle="Who owes you, and how overdue they are.">
      {error ? <p className="form-error">{error}</p> : null}

      <div className="debtor-hero">
        <span className="debtor-hero-eyebrow">Total outstanding</span>
        <strong className="debtor-hero-value">{naira(totals.outstanding)}</strong>
        {totals.overdue > 0 ? (
          <span className="debtor-hero-pill overdue">{naira(totals.overdue)} overdue</span>
        ) : (
          <span className="debtor-hero-pill ok">Nothing overdue</span>
        )}
      </div>

      <div className="debtor-filter-row">
        <button className={`lending-filter-pill${filter === "all" ? " active" : ""}`} onClick={() => setFilter("all")} type="button">
          All ({debtors.length})
        </button>
        <button className={`lending-filter-pill${filter === "overdue" ? " active" : ""}`} onClick={() => setFilter("overdue")} type="button">
          Overdue ({overdueCount})
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="groups-empty-state">
          <div className="groups-empty-icon">✓</div>
          <div>
            <h3 style={{ margin: 0 }}>{debtors.length === 0 ? "No open debts" : "Nothing overdue"}</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              {debtors.length === 0 ? "When you issue trade credit, unpaid balances show up here." : "Every debt is within its due date."}
            </p>
          </div>
        </div>
      ) : (
        <div className="debtor-list">
          {visible.map((debtor) => {
            const overdue = debtor.daysOverdue > 0;
            return (
              <div className={`debtor-card${overdue ? " overdue" : ""}`} key={debtor.buyerId}>
                <div className="debtor-avatar">{(debtor.name[0] || "?").toUpperCase()}</div>
                <div className="debtor-body">
                  <div className="debtor-row-top">
                    <strong>{debtor.name}</strong>
                    <span className="debtor-amount">{naira(debtor.outstanding)}</span>
                  </div>
                  <small>{debtor.goodsSummary} · {debtor.count} agreement{debtor.count === 1 ? "" : "s"}</small>
                  <small className={overdue ? "debtor-overdue-text" : ""}>
                    {overdue ? `${debtor.daysOverdue} day${debtor.daysOverdue === 1 ? "" : "s"} overdue` : `Due ${debtor.nextDueAt.toLocaleDateString()}`}
                  </small>
                </div>
                <a className="pp-pill-button primary debtor-remind" href={whatsappLink(debtor)} target="_blank" rel="noreferrer">
                  Remind
                </a>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
