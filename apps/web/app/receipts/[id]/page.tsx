"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import type { P2PPublicReceiptResponse } from "@assist/shared";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3007/api";
const signupUrl = "/signup";

const palette = {
  primary: "#003087",
  primarySoft: "#d7e9ff",
  ink: "#0b1f33",
  inkSoft: "#526578",
  line: "#c8d6e5",
  surface: "#ffffff",
  page: "#f0f5fb",
  success: "#1f8a3f",
  successSoft: "#d4f3dd",
  danger: "#c8322c",
  dangerSoft: "#ffe1de",
  warning: "#9a6400",
  warningSoft: "#ffeab3"
};

const naira = (value: number) => `NGN ${value.toLocaleString()}`;

function methodLabel(method: P2PPublicReceiptResponse["method"]) {
  if (method === "WALLET") return "Assist wallet";
  if (method === "BANK_TRANSFER") return "Bank transfer";
  if (method === "CASH") return "Cash";
  return "Other";
}

function confirmationPresentation(c: P2PPublicReceiptResponse["confirmation"]) {
  if (c === "WITNESSED" || c === "CONFIRMED")
    return { label: "Confirmed", color: palette.success, background: palette.successSoft };
  if (c === "DISPUTED") return { label: "Disputed", color: palette.danger, background: palette.dangerSoft };
  return { label: "Awaiting your confirmation", color: palette.warning, background: palette.warningSoft };
}

export default function PublicReceiptPage() {
  // useSearchParams opts the subtree out of static prerender; the Suspense
  // boundary is what keeps `next build` from failing the export.
  return (
    <Suspense fallback={null}>
      <PublicReceiptContent />
    </Suspense>
  );
}

function PublicReceiptContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [receipt, setReceipt] = useState<P2PPublicReceiptResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.id || !token) {
      setState("missing");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/p2p-agreements/public/receipts/${params.id}?token=${token}`);
        const payload = (await response.json()) as { data: P2PPublicReceiptResponse | null };
        if (cancelled) return;
        if (!response.ok || !payload.data) {
          setState("missing");
          return;
        }
        setReceipt(payload.data);
        setState("ready");
      } catch {
        if (!cancelled) setState("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params?.id, token]);

  async function act(kind: "confirm" | "dispute") {
    if (!params?.id) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/p2p-agreements/public/receipts/${params.id}/${kind}?token=${token}`, {
        method: "POST"
      });
      const payload = (await response.json()) as { error?: { message?: string } };
      if (!response.ok || payload.error) {
        throw new Error(payload.error?.message ?? "Something went wrong.");
      }
      // Reflect the new state locally.
      setReceipt((current) =>
        current ? { ...current, confirmation: kind === "confirm" ? "CONFIRMED" : "DISPUTED", canConfirm: false } : current
      );
      setMessage(
        kind === "confirm"
          ? "Thank you — the payment is confirmed."
          : "Noted — you've flagged that you didn't receive this payment."
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const card: React.CSSProperties = {
    width: "min(460px, 100%)",
    background: palette.surface,
    border: `1px solid ${palette.line}`,
    borderRadius: 18,
    padding: 24,
    boxShadow: "0 24px 70px rgba(0, 28, 100, 0.12)"
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: palette.page,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "32px 16px 48px",
        color: palette.ink,
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 24 }}>
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            background: palette.primary,
            color: "#fff",
            display: "grid",
            placeItems: "center",
            fontWeight: 800
          }}
        >
          A
        </span>
        <strong>Assist</strong>
      </div>

      {state === "loading" ? (
        <div style={{ ...card, textAlign: "center", color: palette.inkSoft }}>Loading receipt…</div>
      ) : state === "missing" ? (
        <div style={{ ...card, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Receipt not found</h1>
          <p style={{ color: palette.inkSoft, margin: 0 }}>
            This receipt link is invalid or has expired. Ask the sender to share it again.
          </p>
        </div>
      ) : receipt ? (
        (() => {
          const conf = confirmationPresentation(receipt.confirmation);
          return (
            <div style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 12px",
                    borderRadius: 999,
                    background: palette.primary,
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 800
                  }}
                >
                  ✓ Paid via Assist
                </span>
                <span style={{ fontSize: 13, fontWeight: 700, color: palette.inkSoft }}>{receipt.receiptNumber}</span>
              </div>

              <div
                style={{
                  margin: "16px 0",
                  padding: 16,
                  borderRadius: 14,
                  background: palette.page,
                  border: `1px solid ${palette.line}`
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: palette.inkSoft }}>
                  Amount paid
                </div>
                <div style={{ fontSize: 30, fontWeight: 800 }}>{naira(receipt.amount)}</div>
              </div>

              <dl style={{ display: "grid", gap: 10, margin: 0 }}>
                {[
                  [receipt.payerRole, receipt.payerName],
                  [receipt.payeeRole, receipt.payeeName],
                  ["For", `${receipt.documentTitle}${receipt.subjectReference ? ` · ${receipt.subjectReference}` : ""}`],
                  ["Method", methodLabel(receipt.method)],
                  ["Date", new Date(receipt.paidAt).toLocaleDateString()],
                  ...(receipt.payerReference ? [["Reference", receipt.payerReference]] : [])
                ].map(([label, value]) => (
                  <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 13.5 }}>
                    <dt style={{ color: palette.inkSoft }}>{label}</dt>
                    <dd style={{ margin: 0, fontWeight: 700, textAlign: "right" }}>{value}</dd>
                  </div>
                ))}
              </dl>

              <div
                style={{
                  margin: "16px 0",
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: conf.background,
                  color: conf.color,
                  fontSize: 13,
                  fontWeight: 700,
                  textAlign: "center"
                }}
              >
                {conf.label}
              </div>

              {message ? (
                <p style={{ margin: "0 0 16px", fontSize: 13, color: palette.ink, textAlign: "center" }}>{message}</p>
              ) : null}

              {receipt.canConfirm ? (
                <>
                  <p style={{ fontSize: 13, color: palette.inkSoft, lineHeight: 1.5, margin: "0 0 12px" }}>
                    {receipt.payerName} says they paid you {naira(receipt.amount)}. Did you receive it?
                  </p>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button
                      disabled={busy}
                      onClick={() => act("confirm")}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        border: 0,
                        borderRadius: 999,
                        background: palette.primary,
                        color: "#fff",
                        fontWeight: 800,
                        cursor: "pointer"
                      }}
                      type="button"
                    >
                      Yes, I received it
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => act("dispute")}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        border: `1px solid ${palette.line}`,
                        borderRadius: 999,
                        background: palette.surface,
                        color: palette.ink,
                        fontWeight: 700,
                        cursor: "pointer"
                      }}
                      type="button"
                    >
                      No, I didn't
                    </button>
                  </div>
                </>
              ) : null}

              <div
                style={{
                  marginTop: 20,
                  paddingTop: 16,
                  borderTop: `1px solid ${palette.line}`,
                  textAlign: "center"
                }}
              >
                <p style={{ fontSize: 13, color: palette.inkSoft, lineHeight: 1.5, margin: "0 0 12px" }}>
                  On Assist you can document your {receipt.payerRole.toLowerCase()}s, issue receipts, and send payment
                  reminders — at zero cost.
                </p>
                <a
                  href={signupUrl}
                  style={{
                    display: "inline-block",
                    padding: "10px 20px",
                    borderRadius: 999,
                    background: palette.primarySoft,
                    color: palette.primary,
                    fontWeight: 800,
                    textDecoration: "none",
                    fontSize: 14
                  }}
                >
                  Get started free →
                </a>
              </div>
            </div>
          );
        })()
      ) : null}
    </main>
  );
}
