"use client";

import type { TradeCreditPublicViewResponse } from "@assist/shared";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3007/api";

type PublicAgreement = TradeCreditPublicViewResponse["agreement"];

function money(value: number) {
  return `NGN ${value.toLocaleString()}`;
}

const COUNTRY_NAMES: Record<string, string> = { NG: "Nigeria", GH: "Ghana", KE: "Kenya", ZA: "South Africa", US: "United States", GB: "United Kingdom" };
function countryLabel(code: string) {
  const c = (code ?? "").trim().toUpperCase();
  return COUNTRY_NAMES[c] ? `${COUNTRY_NAMES[c]} (${c})` : c;
}

function filenameFor(agreement: PublicAgreement) {
  return `assist-trade-agreement-${agreement.id.slice(0, 8).toUpperCase()}`;
}

export default function TradeCreditAgreementPdfPage() {
  const params = useParams<{ id: string }>();
  const [agreement, setAgreement] = useState<PublicAgreement | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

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
        document.title = `${filenameFor(payload.data.agreement)}.pdf`;
      } catch {
        if (!cancelled) setState("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params?.id]);

  return (
    <main className="agreement-pdf-page">
      <div className="agreement-pdf-toolbar">
        <div>
          <strong>Trade agreement PDF</strong>
          <span>{agreement ? filenameFor(agreement) : "Loading document"}</span>
        </div>
        <button className="pp-pill-button primary" disabled={!agreement} onClick={() => window.print()} type="button">
          Save / print PDF
        </button>
      </div>

      {state === "loading" ? <p className="agreement-pdf-state">Loading agreement...</p> : null}
      {state === "missing" ? <p className="agreement-pdf-state">Agreement not found.</p> : null}

      {agreement ? (
        <article className="agreement-pdf-sheet" id="agreement-pdf-doc">
          <header className="agreement-pdf-head">
            <div>
              <p>ASSIST</p>
              <h1>{agreement.agreementDocumentTitle ?? "Trade Credit Agreement"}</h1>
            </div>
            <div className="agreement-pdf-badge">
              <span>Version</span>
              <strong>{agreement.agreementVersion}</strong>
            </div>
          </header>

          <section className="agreement-pdf-parties">
            <div>
              <span>Supplier</span>
              <strong>{agreement.businessName}</strong>
              <small>{agreement.businessVerified ? "Verified business" : "Business record"}</small>
            </div>
            <div>
              <span>Buyer</span>
              <strong>{agreement.buyerFirstName}</strong>
              <small>{agreement.buyerOnAssist ? "Assist account" : "Invited buyer"}</small>
            </div>
          </section>

          <section className="agreement-pdf-summary">
            <div>
              <span>Agreement type</span>
              <strong>{agreement.agreementType === "SERVICE" ? "Service trade credit" : "Goods trade credit"}</strong>
            </div>
            <div>
              <span>Credit amount</span>
              <strong>{money(agreement.creditAmount)}</strong>
            </div>
            <div>
              <span>Outstanding</span>
              <strong>{money(agreement.outstanding)}</strong>
            </div>
            <div>
              <span>Due date</span>
              <strong>{new Date(agreement.dueAt).toLocaleDateString()}</strong>
            </div>
            <div>
              <span>Status</span>
              <strong>{agreement.status}</strong>
            </div>
            <div>
              <span>Law reference</span>
              <strong>{countryLabel(agreement.governingLawCountry)}</strong>
            </div>
          </section>

          <section className="agreement-pdf-body">
            {(agreement.agreementDocumentBody ?? "Agreement document is unavailable.").split("\n").map((line, index) =>
              line.trim() ? <p key={`${line}-${index}`}>{line}</p> : <br key={`space-${index}`} />
            )}
          </section>

          <footer className="agreement-pdf-footer">
            <div>
              <span>Document hash</span>
              <strong>{agreement.agreementDocumentHash ?? "Pending"}</strong>
            </div>
            <div>
              <span>Accepted hash</span>
              <strong>{agreement.acceptedDocumentHash ?? "Not accepted yet"}</strong>
            </div>
            <div>
              <span>Generated</span>
              <strong>{new Date(agreement.proposedAt).toLocaleString()}</strong>
            </div>
          </footer>
        </article>
      ) : null}
    </main>
  );
}
