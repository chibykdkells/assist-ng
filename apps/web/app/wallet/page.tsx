"use client";

import { useEffect, useMemo, useState } from "react";
import type { WalletResponse, WalletTransactionsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import {
  createWallet,
  depositToWallet,
  getWallet,
  getWalletTransactions,
  withdrawFromWallet
} from "../lib/api";
import { useSession } from "../lib/session";

function describeTransaction(tx: { type: string; label?: string; providerReference: string | null }) {
  if (tx.label) return tx.label;
  const ref = tx.providerReference ?? "";
  if (ref.startsWith("mock-deposit")) return "Deposit";
  if (ref.startsWith("mock-withdrawal")) return "Withdrawal";
  if (ref.startsWith("mock-payout")) return "Payout";
  if (ref.startsWith("mock-recovery")) return "Recovery debit";
  if (ref.startsWith("p2p-")) return tx.type === "CREDIT" ? "Lending payback received" : "Lending payback";
  if (ref.startsWith("trade-credit-")) return tx.type === "CREDIT" ? "Trade credit payment received" : "Trade credit payback";
  return tx.type === "CREDIT" ? "Credit" : "Debit";
}

function txIcon(label: string) {
  if (label.startsWith("Deposit") || label.includes("funding")) return "↓";
  if (label.startsWith("Withdraw")) return "↑";
  if (label.includes("Payout")) return "★";
  if (label.includes("Recovery")) return "↻";
  if (label.includes("Rent")) return "⌂";
  if (label.includes("Installment")) return "▤";
  if (label.includes("Salary")) return "₦";
  if (label.includes("Service")) return "◫";
  if (label.includes("Agreement")) return "↔";
  if (label.includes("Lending") || label.includes("Loan")) return "↔";
  if (label.includes("Trade")) return "▤";
  return "•";
}

function txTone(label: string): "deposit" | "withdrawal" | "success" | "warning" | "lending" | "office" | "neutral" {
  if (label.startsWith("Deposit") || label.includes("funding")) return "deposit";
  if (label.startsWith("Withdraw")) return "withdrawal";
  if (label.includes("Payout") || label.includes("received") || label.includes("repaid")) return "success";
  if (label.includes("Recovery")) return "warning";
  if (label.includes("Rent") || label.includes("Installment") || label.includes("Salary") || label.includes("Service") || label.includes("Agreement")) return "office";
  if (label.includes("Lending") || label.includes("Loan")) return "lending";
  if (label.includes("Trade")) return "office";
  return "neutral";
}

export default function WalletPage() {
  const { session } = useSession();
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionsListResponse>({ transactions: [] });
  const [busy, setBusy] = useState<"idle" | "deposit" | "withdraw" | "create">("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<"deposit" | "withdraw" | null>(null);
  const [depositAmount, setDepositAmount] = useState("5000");
  const [withdrawAmount, setWithdrawAmount] = useState("1000");

  async function reload() {
    if (!session) return;
    const token = session.tokens.accessToken;
    const [w, txs] = await Promise.all([
      getWallet(token).catch(() => null),
      getWalletTransactions(token, 20).catch(() => ({ transactions: [] }))
    ]);
    setWallet(w);
    setTransactions(txs);
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  async function onCreate() {
    if (!session) return;
    setBusy("create");
    setError(null);
    try {
      await createWallet(session.tokens.accessToken);
      await reload();
      setNotice("Wallet created.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to create wallet.");
    } finally {
      setBusy("idle");
    }
  }

  async function onDeposit() {
    if (!session) return;
    setBusy("deposit");
    setError(null);
    setNotice(null);
    try {
      await depositToWallet(session.tokens.accessToken, Number(depositAmount));
      await reload();
      setNotice(`Deposited ₦${Number(depositAmount).toLocaleString()}.`);
      setActiveAction(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Deposit failed.");
    } finally {
      setBusy("idle");
    }
  }

  async function onWithdraw() {
    if (!session) return;
    setBusy("withdraw");
    setError(null);
    setNotice(null);
    try {
      await withdrawFromWallet(session.tokens.accessToken, Number(withdrawAmount));
      await reload();
      setNotice(`Withdrew ₦${Number(withdrawAmount).toLocaleString()}.`);
      setActiveAction(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Withdrawal failed.");
    } finally {
      setBusy("idle");
    }
  }

  const balance = wallet?.wallet?.balance ?? 0;
  const hasWallet = Boolean(wallet?.wallet);

  const summary = useMemo(() => {
    const stats = { credits: 0, debits: 0 };
    for (const tx of transactions.transactions) {
      if (tx.type === "CREDIT") stats.credits += tx.amount;
      else stats.debits += tx.amount;
    }
    return stats;
  }, [transactions]);

  return (
    <AppShell title="Wallet" subtitle="Deposits, withdrawals, and ledger history.">
      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="wallet-notice">✓ {notice}</p> : null}

      {!hasWallet ? (
        <div className="groups-empty-state">
          <div className="groups-empty-icon">₦</div>
          <div>
            <h3 style={{ margin: 0 }}>You don't have a wallet yet</h3>
            <p style={{ margin: "8px 0 14px", color: "var(--on-surface-variant)" }}>
              Create one to deposit funds and start using the platform.
            </p>
            <button className="pp-pill-button primary" disabled={busy !== "idle"} onClick={onCreate} type="button">
              {busy === "create" ? "Creating…" : "Create wallet"}
            </button>
          </div>
        </div>
      ) : (
        <>
          <section className="wallet-hero">
            <div className="wallet-hero-eyebrow">Available balance</div>
            <div className="wallet-hero-amount">₦{balance.toLocaleString()}</div>
            <div className="wallet-hero-stats">
              <div>
                <span>Total in</span>
                <strong>₦{summary.credits.toLocaleString()}</strong>
              </div>
              <div className="wallet-hero-stats-divider" />
              <div>
                <span>Total out</span>
                <strong>₦{summary.debits.toLocaleString()}</strong>
              </div>
            </div>
            <div className="wallet-hero-actions">
              <button
                className={`wallet-hero-action${activeAction === "deposit" ? " active" : ""}`}
                onClick={() => setActiveAction(activeAction === "deposit" ? null : "deposit")}
                type="button"
              >
                <span className="wallet-hero-action-icon">↓</span>
                Fund wallet
              </button>
              <button
                className={`wallet-hero-action ghost${activeAction === "withdraw" ? " active" : ""}`}
                onClick={() => setActiveAction(activeAction === "withdraw" ? null : "withdraw")}
                type="button"
              >
                <span className="wallet-hero-action-icon">↑</span>
                Withdraw
              </button>
              <button
                className="wallet-hero-action ghost"
                onClick={() => {
                  const el = document.getElementById("wallet-history");
                  el?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                type="button"
              >
                <span className="wallet-hero-action-icon">▤</span>
                History
              </button>
            </div>
          </section>

          {activeAction ? (
            <div className="wallet-action-panel">
              <div className="wallet-action-panel-head">
                <h3>{activeAction === "deposit" ? "Fund your wallet" : "Withdraw to your bank"}</h3>
                <button
                  aria-label="Close"
                  className="wallet-action-panel-close"
                  onClick={() => setActiveAction(null)}
                  type="button"
                >
                  ✕
                </button>
              </div>
              <p className="wallet-action-panel-hint">
                {activeAction === "deposit"
                  ? "Funds will reflect immediately in your wallet."
                  : "Withdrawals settle to the bank account linked to your Assist wallet."}
              </p>
              <label className="wallet-amount-field">
                <span>Amount</span>
                <div className="wallet-amount-input">
                  <span className="wallet-amount-currency">₦</span>
                  <input
                    inputMode="numeric"
                    min={100}
                    onChange={(event) =>
                      activeAction === "deposit"
                        ? setDepositAmount(event.target.value)
                        : setWithdrawAmount(event.target.value)
                    }
                    type="number"
                    value={activeAction === "deposit" ? depositAmount : withdrawAmount}
                  />
                </div>
              </label>
              <div className="wallet-quick-amounts">
                {[1000, 5000, 10000, 20000].map((amount) => (
                  <button
                    className="wallet-quick-amount"
                    key={amount}
                    onClick={() => {
                      if (activeAction === "deposit") setDepositAmount(String(amount));
                      else setWithdrawAmount(String(amount));
                    }}
                    type="button"
                  >
                    ₦{amount.toLocaleString()}
                  </button>
                ))}
              </div>
              <button
                className="pp-pill-button primary"
                disabled={busy !== "idle" || (activeAction === "withdraw" && balance < Number(withdrawAmount || 0))}
                onClick={activeAction === "deposit" ? onDeposit : onWithdraw}
                style={{ marginTop: 8 }}
                type="button"
              >
                {busy === activeAction ? "Processing…" : activeAction === "deposit" ? "Confirm deposit" : "Confirm withdrawal"}
              </button>
            </div>
          ) : null}

          <div className="pp-section" id="wallet-history">
            <h2 className="pp-section-title">Transaction history</h2>
            {transactions.transactions.length === 0 ? (
              <div className="groups-empty-state">
                <div className="groups-empty-icon">▤</div>
                <div>
                  <h3 style={{ margin: 0 }}>No transactions yet</h3>
                  <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                    Once you fund or use your wallet, the ledger will populate here.
                  </p>
                </div>
              </div>
            ) : (
              <div className="wallet-history-list">
                {transactions.transactions.map((tx) => {
                  const label = describeTransaction(tx);
                  const isCredit = tx.type === "CREDIT";
                  return (
                    <div className="wallet-history-row" key={tx.id}>
                      <div className={`cat-badge ${txTone(label)}`}>
                        {txIcon(label)}
                      </div>
                      <div className="wallet-history-body">
                        <strong>{label}</strong>
                        <small>
                          {new Date(tx.createdAt).toLocaleString()} · {tx.status}
                        </small>
                      </div>
                      <strong className={`wallet-history-amount ${isCredit ? "credit" : "debit"}`}>
                        {isCredit ? "+" : "−"}₦{tx.amount.toLocaleString()}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
