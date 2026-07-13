"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { TradeCreditPublicViewResponse } from "@assist/shared";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3007/api";

type PublicAgreement = TradeCreditPublicViewResponse["agreement"];

const COUNTRY_NAMES: Record<string, string> = { NG: "Nigeria", GH: "Ghana", KE: "Kenya", ZA: "South Africa", US: "United States", GB: "United Kingdom" };
function countryLabel(code: string) {
  const c = (code ?? "").trim().toUpperCase();
  return COUNTRY_NAMES[c] ? `${COUNTRY_NAMES[c]} (${c})` : c;
}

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

function statusPresentation(agreement: PublicAgreement): { label: string; color: string; background: string } {
  const overdue =
    (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") &&
    new Date(agreement.dueAt).getTime() < Date.now();
  if (agreement.status === "COMPLETED") {
    return { label: "Fully settled", color: palette.success, background: palette.successSoft };
  }
  if (agreement.status === "DEFAULTED" || overdue) {
    return { label: overdue ? "Overdue" : "Defaulted", color: palette.danger, background: palette.dangerSoft };
  }
  if (agreement.status === "PROPOSED") {
    return { label: "Awaiting confirmation", color: palette.warning, background: palette.warningSoft };
  }
  return { label: "Active", color: palette.primary, background: palette.primarySoft };
}

export default function PublicTradeCreditPage() {
  const params = useParams<{ id: string }>();
  const [agreement, setAgreement] = useState<PublicAgreement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [accepting, setAccepting] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [acceptName, setAcceptName] = useState("");

  useEffect(() => {
    if (!params?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/trade-credit/public/${params.id}`);
        const payload = (await response.json()) as { data: TradeCreditPublicViewResponse | null };
        if (cancelled) return;
        if (!response.ok || !payload.data) {
          setState("missing");
          return;
        }
        setAgreement(payload.data.agreement);
        setState("ready");
      } catch {
        if (!cancelled) setState("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params?.id]);

  async function onAcceptAgreement() {
    if (!agreement?.agreementDocumentHash) {
      setFormMessage("Refresh this page before accepting. The document reference is missing.");
      return;
    }
    setAccepting(true);
    setFormMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/trade-credit/public/${agreement.id}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceptedDocumentHash: agreement.agreementDocumentHash,
          acceptedByName: acceptName.trim() || undefined
        })
      });
      const payload = (await response.json()) as { data?: { agreement: PublicAgreement }; error?: { message?: string } };
      if (!response.ok || payload.error || !payload.data) {
        throw new Error(payload.error?.message ?? "Unable to accept this agreement.");
      }
      setAgreement({ ...agreement, ...payload.data.agreement, repayments: agreement.repayments });
      setFormMessage("Agreement accepted. Thank you — the business has been notified.");
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : "Unable to accept this agreement.");
    } finally {
      setAccepting(false);
    }
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: palette.page,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "32px 16px 48px",
        fontFamily: "inherit"
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <span
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: palette.primary,
            color: "#fff",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 900,
            fontSize: 16
          }}
        >
          A
        </span>
        <span style={{ fontWeight: 800, color: palette.ink, letterSpacing: 0.4 }}>ASSIST</span>
      </div>

      {state === "loading" ? (
        <p style={{ color: palette.inkSoft }}>Loading agreement…</p>
      ) : null}

      {state === "missing" ? (
        <section style={{ maxWidth: 460, textAlign: "center" }}>
          <h1 style={{ color: palette.ink, fontSize: 22 }}>Agreement not found</h1>
          <p style={{ color: palette.inkSoft, lineHeight: 1.6 }}>
            This link may be incomplete or the record may have been removed. Please ask the business that sent it to
            share the link again.
          </p>
        </section>
      ) : null}

      {state === "ready" && agreement ? (
        <section
          style={{
            width: "100%",
            maxWidth: 460,
            background: palette.surface,
            border: `1px solid ${palette.line}`,
            borderRadius: 16,
            padding: 24
          }}
        >
          <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: 1, color: palette.inkSoft }}>
            {agreement.agreementType === "SERVICE" ? "SERVICE CREDIT AGREEMENT" : "CREDIT AGREEMENT RECORD"}
          </p>
          <h1 style={{ margin: "6px 0 2px", fontSize: 22, color: palette.ink, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {agreement.businessName}
            {agreement.businessVerified ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 800,
                  color: palette.success,
                  background: palette.successSoft,
                  borderRadius: 999,
                  padding: "3px 10px"
                }}
              >
                ✓ Verified Business
              </span>
            ) : null}
          </h1>
          <p style={{ margin: 0, color: palette.inkSoft, fontSize: 14 }}>
            recorded this agreement with {agreement.buyerFirstName}
          </p>

          <div
            style={{
              margin: "18px 0",
              padding: 16,
              borderRadius: 12,
              background: palette.page,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12
            }}
          >
            <div>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 800, color: palette.inkSoft }}>OUTSTANDING</p>
              <p style={{ margin: "2px 0 0", fontSize: 28, fontWeight: 900, color: palette.ink }}>
                ₦{agreement.outstanding.toLocaleString()}
              </p>
            </div>
            {(() => {
              const status = statusPresentation(agreement);
              return (
                <span
                  style={{
                    padding: "6px 12px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 800,
                    color: status.color,
                    background: status.background,
                    whiteSpace: "nowrap"
                  }}
                >
                  {status.label}
                </span>
              );
            })()}
          </div>

          <dl style={{ margin: 0, display: "grid", rowGap: 10 }}>
            {[
              ["For", agreement.goodsDescription],
              ["Total credit", `₦${agreement.creditAmount.toLocaleString()}`],
              ["Paid so far", `₦${agreement.repaidTotal.toLocaleString()}`],
              ["Due date", new Date(agreement.dueAt).toLocaleDateString()],
              ["Law reference", countryLabel(agreement.governingLawCountry)],
              ["Recorded on", new Date(agreement.proposedAt).toLocaleDateString()]
            ].map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                <dt style={{ color: palette.inkSoft, fontSize: 13, fontWeight: 700 }}>{label}</dt>
                <dd style={{ margin: 0, color: palette.ink, fontSize: 13, fontWeight: 700, textAlign: "right" }}>
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {agreement.repayments.length > 0 ? (
            <div style={{ marginTop: 18, borderTop: `1px solid ${palette.line}`, paddingTop: 14 }}>
              <p style={{ margin: "0 0 8px", fontSize: 11, fontWeight: 800, letterSpacing: 1, color: palette.inkSoft }}>
                PAYMENT HISTORY
              </p>
              {agreement.repayments.map((repayment) => (
                <div
                  key={repayment.id}
                  style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", fontSize: 13 }}
                >
                  <span style={{ color: palette.inkSoft }}>{new Date(repayment.paidAt).toLocaleDateString()}</span>
                  <span style={{ color: palette.success, fontWeight: 800 }}>
                    ₦{repayment.amount.toLocaleString()} paid
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {agreement.agreementDocumentBody ? (
            <div style={{ marginTop: 18, borderTop: `1px solid ${palette.line}`, paddingTop: 16 }}>
              <p style={{ margin: "0 0 8px", fontSize: 11, fontWeight: 800, letterSpacing: 1, color: palette.inkSoft }}>
                DOCUMENT TO REVIEW
              </p>
              <Link
                href={`/trade-credit/${agreement.id}/pdf`}
                style={{
                  display: "inline-flex",
                  marginBottom: 12,
                  background: palette.primary,
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: 13,
                  padding: "9px 14px",
                  borderRadius: 10,
                  textDecoration: "none"
                }}
                target="_blank"
              >
                Open PDF document
              </Link>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  color: palette.ink,
                  background: "#f8fbff",
                  border: `1px solid ${palette.line}`,
                  borderRadius: 12,
                  padding: 14,
                  fontFamily: "inherit",
                  fontSize: 13,
                  lineHeight: 1.6
                }}
              >
                {agreement.agreementDocumentBody}
              </pre>
              {agreement.agreementDocumentHash ? (
                <p style={{ margin: "8px 0 0", color: palette.inkSoft, fontSize: 11, overflowWrap: "anywhere" }}>
                  Version {agreement.agreementVersion} reference: {agreement.agreementDocumentHash}
                </p>
              ) : null}
            </div>
          ) : null}

          {agreement.status === "PROPOSED" ? (
            <div
              style={{
                marginTop: 20,
                padding: 16,
                borderRadius: 12,
                background: palette.primarySoft,
                textAlign: "left"
              }}
            >
              <p style={{ margin: "0 0 12px", color: palette.ink, fontSize: 13, lineHeight: 1.6 }}>
                Review the agreement above. Tap the button to confirm you agree to these terms — no account or sign-up
                needed. Your confirmation is recorded and the business is notified.
              </p>
              <label style={{ display: "grid", gap: 5, color: palette.ink, fontSize: 12, fontWeight: 800, marginBottom: 12 }}>
                Your name (optional)
                <input
                  onChange={(event) => setAcceptName(event.target.value)}
                  placeholder={agreement.buyerFirstName}
                  type="text"
                  value={acceptName}
                  style={{
                    border: `1px solid ${palette.line}`,
                    borderRadius: 10,
                    fontSize: 14,
                    minHeight: 42,
                    padding: "0 12px"
                  }}
                />
              </label>
              <button
                disabled={accepting}
                onClick={onAcceptAgreement}
                style={{
                  background: accepting ? palette.inkSoft : palette.success,
                  border: 0,
                  borderRadius: 10,
                  color: "#fff",
                  cursor: accepting ? "default" : "pointer",
                  fontWeight: 900,
                  minHeight: 46,
                  width: "100%"
                }}
                type="button"
              >
                {accepting ? "Accepting..." : "Accept this agreement"}
              </button>
              {formMessage ? (
                <p style={{ margin: "10px 0 0", color: formMessage.startsWith("Agreement accepted") ? palette.success : palette.danger, fontSize: 12, lineHeight: 1.5 }}>
                  {formMessage}
                </p>
              ) : null}
            </div>
          ) : (
            <div
              style={{
                marginTop: 20,
                padding: 14,
                borderRadius: 12,
                background: palette.successSoft,
                textAlign: "center",
                color: palette.success,
                fontWeight: 800,
                fontSize: 14
              }}
            >
              {agreement.status === "COMPLETED" ? "This agreement is fully settled." : "This agreement has been accepted and is active."}
            </div>
          )}

          <p style={{ marginTop: 18, marginBottom: 0, color: palette.inkSoft, fontSize: 12, lineHeight: 1.6 }}>
            Didn&apos;t have this arrangement with {agreement.businessName}? You can ignore this page, or claim the
            record and dispute it from your account.
          </p>
        </section>
      ) : null}

      <p style={{ marginTop: 24, color: palette.inkSoft, fontSize: 12 }}>
        Assist — financial trust infrastructure
      </p>
    </main>
  );
}
