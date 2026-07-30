"use client";

import Link from "next/link";
import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import type { P2PPublicViewResponse } from "@assist/shared";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3007/api";

type PublicAgreement = P2PPublicViewResponse["agreement"];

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

function statusPresentation(agreement: PublicAgreement) {
  const overdue =
    (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") &&
    new Date(agreement.dueAt).getTime() < Date.now();
  if (agreement.status === "COMPLETED") return { label: "Fully settled", color: palette.success, background: palette.successSoft };
  if (agreement.status === "DEFAULTED" || overdue) return { label: overdue ? "Overdue" : "Defaulted", color: palette.danger, background: palette.dangerSoft };
  if (agreement.status === "PROPOSED") {
    return agreement.acceptedAt
      ? { label: "Wallet setup needed", color: palette.warning, background: palette.warningSoft }
      : { label: "Awaiting acceptance", color: palette.warning, background: palette.warningSoft };
  }
  return { label: "Active", color: palette.primary, background: palette.primarySoft };
}

export default function PublicP2PAgreementPage() {
  const params = useParams<{ id: string }>();
  const [agreement, setAgreement] = useState<PublicAgreement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [accepting, setAccepting] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  useEffect(() => {
    if (!params?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${apiBaseUrl}/p2p-agreements/public/${params.id}`);
        const payload = (await response.json()) as { data: P2PPublicViewResponse | null };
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

  async function onAcceptAgreement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!agreement?.agreementDocumentHash) {
      setFormMessage("Refresh this page before accepting. The document reference is missing.");
      return;
    }
    setAccepting(true);
    setFormMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/p2p-agreements/public/${agreement.id}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          phone,
          password,
          firstName: firstName.trim() || undefined,
          lastName: lastName.trim() || undefined,
          acceptedDocumentHash: agreement.agreementDocumentHash
        })
      });
      const payload = (await response.json()) as {
        data?: { agreement: PublicAgreement; nextStep?: string };
        error?: { message?: string };
      };
      if (!response.ok || payload.error || !payload.data) {
        throw new Error(payload.error?.message ?? "Unable to accept this agreement.");
      }
      setAgreement({ ...agreement, ...payload.data.agreement, repayments: agreement.repayments });
      setFormMessage(
        payload.data.nextStep === "BORROWER_WALLET_REQUIRED"
          ? "Agreement accepted. Sign in and create your wallet so funds can be disbursed."
          : "Agreement accepted. Your Assist account is ready and the loan is active."
      );
    } catch (error) {
      setFormMessage(error instanceof Error ? error.message : "Unable to accept this agreement.");
    } finally {
      setAccepting(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", background: palette.page, display: "flex", flexDirection: "column", alignItems: "center", padding: "32px 16px 48px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <span style={{ width: 34, height: 34, borderRadius: 10, background: palette.primary, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900 }}>A</span>
        <span style={{ fontWeight: 800, color: palette.ink, letterSpacing: 0.4 }}>ASSIST</span>
      </div>

      {state === "loading" ? <p style={{ color: palette.inkSoft }}>Loading agreement...</p> : null}
      {state === "missing" ? (
        <section style={{ maxWidth: 460, textAlign: "center" }}>
          <h1 style={{ color: palette.ink, fontSize: 22 }}>Agreement not found</h1>
          <p style={{ color: palette.inkSoft, lineHeight: 1.6 }}>This link may be incomplete. Please ask the lender to share it again.</p>
        </section>
      ) : null}

      {state === "ready" && agreement ? (
        <section style={{ width: "100%", maxWidth: 520, background: palette.surface, border: `1px solid ${palette.line}`, borderRadius: 16, padding: 24 }}>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: 1, color: palette.inkSoft }}>PERSONAL LENDING AGREEMENT</p>
          <h1 style={{ margin: "6px 0 2px", fontSize: 22, color: palette.ink }}>{agreement.lenderName}</h1>
          <p style={{ margin: 0, color: palette.inkSoft, fontSize: 14 }}>sent this agreement to {agreement.borrowerFirstName}</p>

          <div style={{ margin: "18px 0", padding: 16, borderRadius: 12, background: palette.page, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <div>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 800, color: palette.inkSoft }}>TOTAL REPAYABLE</p>
              <p style={{ margin: "2px 0 0", fontSize: 28, fontWeight: 900, color: palette.ink }}>₦{agreement.totalRepayable.toLocaleString()}</p>
            </div>
            {(() => {
              const status = statusPresentation(agreement);
              return <span style={{ padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 800, color: status.color, background: status.background, whiteSpace: "nowrap" }}>{status.label}</span>;
            })()}
          </div>

          <dl style={{ margin: 0, display: "grid", rowGap: 10 }}>
            {[
              ["Principal", `₦${agreement.principalAmount.toLocaleString()}`],
              ["Interest/fee", `₦${agreement.interestAmount.toLocaleString()}`],
              ["Paid so far", `₦${agreement.repaidTotal.toLocaleString()}`],
              ["Due date", new Date(agreement.dueAt).toLocaleDateString()],
              ["Law reference", agreement.governingLawCountry],
              ["Purpose", agreement.purpose ?? "Personal lending"]
            ].map(([label, value]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 16 }}>
                <dt style={{ color: palette.inkSoft, fontSize: 13, fontWeight: 700 }}>{label}</dt>
                <dd style={{ margin: 0, color: palette.ink, fontSize: 13, fontWeight: 700, textAlign: "right" }}>{value}</dd>
              </div>
            ))}
          </dl>

          {agreement.agreementDocumentBody ? (
            <div style={{ marginTop: 18, borderTop: `1px solid ${palette.line}`, paddingTop: 16 }}>
              <p style={{ margin: "0 0 8px", fontSize: 11, fontWeight: 800, letterSpacing: 1, color: palette.inkSoft }}>DOCUMENT TO REVIEW</p>
              <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", color: palette.ink, background: "#f8fbff", border: `1px solid ${palette.line}`, borderRadius: 12, padding: 14, fontFamily: "inherit", fontSize: 13, lineHeight: 1.6 }}>
                {agreement.agreementDocumentBody}
              </pre>
              {agreement.agreementDocumentHash ? (
                <p style={{ margin: "8px 0 0", color: palette.inkSoft, fontSize: 11, overflowWrap: "anywhere" }}>Version {agreement.agreementVersion} reference: {agreement.agreementDocumentHash}</p>
              ) : null}
              <Link
                href={`/agreements/${agreement.id}/pdf`}
                style={{ display: "inline-flex", marginTop: 12, color: palette.primary, fontSize: 13, fontWeight: 800, textDecoration: "none" }}
              >
                Open printable PDF →
              </Link>
            </div>
          ) : null}

          {agreement.status === "PROPOSED" && !agreement.acceptedAt ? (
            <div style={{ marginTop: 20, padding: 16, borderRadius: 12, background: palette.primarySoft }}>
              {agreement.borrowerOnAssist ? (
                <>
                  <p style={{ margin: "0 0 12px", color: palette.ink, fontSize: 13, lineHeight: 1.6 }}>
                    This borrower is already linked to an Assist account. Sign in to review, accept, and monitor this
                    lending agreement from your dashboard.
                  </p>
                  <Link href="/signin" style={{ display: "inline-flex", background: palette.primary, borderRadius: 10, color: "#fff", fontSize: 13, fontWeight: 900, padding: "10px 14px", textDecoration: "none" }}>
                    Sign in to continue
                  </Link>
                </>
              ) : (
                <>
              <p style={{ margin: "0 0 12px", color: palette.ink, fontSize: 13, lineHeight: 1.6 }}>Accepting creates your Assist account and records the exact document version you reviewed.</p>
              <form onSubmit={onAcceptAgreement} style={{ display: "grid", gap: 10 }}>
                {[
                  ["First name", firstName, setFirstName, "text"],
                  ["Last name", lastName, setLastName, "text"],
                  ["Email", email, setEmail, "email"],
                  ["Phone", phone, setPhone, "tel"],
                  ["Password", password, setPassword, "password"]
                ].map(([label, value, setter, type]) => (
                  <label key={label as string} style={{ display: "grid", gap: 5, color: palette.ink, fontSize: 12, fontWeight: 800 }}>
                    {label as string}
                    {label !== "Password" && <span style={{fontSize: "10px", fontWeight: 600, color: palette.inkSoft}}>required</span>}
                    {label === "Password" && <span style={{fontSize: "10px", fontWeight: 600, color: palette.inkSoft}}>optional - set later</span>}
                    <input
                      required={label === "Email" || label === "Phone"}
                      minLength={label === "Password" ? 8 : undefined}
                      onChange={(event) => (setter as (next: string) => void)(event.target.value)}
                      type={type as string}
                      value={value as string}
                      placeholder={label === "Password" ? "You can set this later on your dashboard" : undefined}
                      style={{ border: `1px solid ${palette.line}`, borderRadius: 10, fontSize: 14, minHeight: 42, padding: "0 12px" }}
                    />
                  </label>
                ))}
                <button disabled={accepting} style={{ background: accepting ? palette.inkSoft : palette.primary, border: 0, borderRadius: 10, color: "#fff", cursor: accepting ? "default" : "pointer", fontWeight: 900, minHeight: 44 }} type="submit">
                  {accepting ? "Accepting..." : "Accept agreement"}
                </button>
              </form>
                </>
              )}
              {formMessage ? <p style={{ margin: "10px 0 0", color: formMessage.startsWith("Agreement accepted") ? palette.success : palette.danger, fontSize: 12, lineHeight: 1.5 }}>{formMessage}</p> : null}
            </div>
          ) : (
            <div style={{ marginTop: 20, textAlign: "center" }}>
              <Link href="/signin" style={{ color: palette.primary, fontWeight: 800, fontSize: 14 }}>Sign in to manage this agreement</Link>
            </div>
          )}

          <p style={{ marginTop: 18, marginBottom: 0, color: palette.inkSoft, fontSize: 12, lineHeight: 1.6 }}>Did not have this arrangement with {agreement.lenderName}? You can ignore this page, or claim the record and dispute it from your account.</p>
        </section>
      ) : null}
    </main>
  );
}
