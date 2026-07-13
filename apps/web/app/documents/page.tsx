"use client";

import { useEffect, useMemo, useState } from "react";
import {
  groupBusinessDocuments,
  type BusinessDocumentKind,
  type DocumentsListResponse,
  type PublicBusinessDocumentGroup
} from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { DocumentReviewModal } from "../components/document-review";
import { listDocuments } from "../lib/api";
import { useSession } from "../lib/session";

type KindFilter = "ALL" | BusinessDocumentKind;

const FILTERS: Array<{ value: KindFilter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "INVOICE", label: "Invoices" },
  { value: "RECEIPT", label: "Receipts" }
];

export default function DocumentsPage() {
  const { session } = useSession();
  const [data, setData] = useState<DocumentsListResponse>({ documents: [] });
  const [filter, setFilter] = useState<KindFilter>("ALL");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<PublicBusinessDocumentGroup | null>(null);

  useEffect(() => {
    if (!session) return;
    listDocuments(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load documents."));
  }, [session]);

  const groupedDocuments = useMemo(() => groupBusinessDocuments(data.documents), [data.documents]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupedDocuments.filter((group) => {
      const doc = group.document;
      if (filter !== "ALL" && doc.kind !== filter) return false;
      if (!q) return true;
      return doc.customerName.toLowerCase().includes(q) || (doc.customerPhone ?? "").includes(q);
    });
  }, [filter, groupedDocuments, query]);

  const totals = useMemo(() => {
    const out = { invoices: 0, receipts: 0, owing: 0 };
    for (const group of groupedDocuments) {
      const doc = group.document;
      if (doc.kind === "INVOICE") out.invoices += 1;
      else out.receipts += 1;
      out.owing += doc.balance;
    }
    return out;
  }, [groupedDocuments]);

  return (
    <AppShell
      title="Documents"
      subtitle="Every invoice and receipt you've sent — including fully paid sales."
    >
      {error ? <p className="form-error">{error}</p> : null}

      <div className="reports-stats">
        <div className="reports-stat">
          <span>Invoices</span>
          <strong>{totals.invoices}</strong>
        </div>
        <div className="reports-stat">
          <span>Receipts</span>
          <strong>{totals.receipts}</strong>
        </div>
        <div className="reports-stat">
          <span>Still owing</span>
          <strong>₦{totals.owing.toLocaleString()}</strong>
        </div>
      </div>

      <div className="pp-section">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 8 }}>
            {FILTERS.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  className={`pp-pill-button${active ? " primary" : ""}`}
                  key={option.value}
                  onClick={() => setFilter(option.value)}
                  type="button"
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <input
            aria-label="Search documents"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search customer name or phone"
            style={{
              flex: "1 1 220px",
              minWidth: 200,
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid var(--outline-variant, #c8d6e5)",
              fontSize: 14
            }}
            value={query}
          />
        </div>

        {visible.length === 0 ? (
          <p style={{ color: "var(--on-surface-variant)", padding: "24px 0", textAlign: "center" }}>
            {data.documents.length === 0
              ? "No documents yet. Every invoice or receipt you send from the app appears here automatically."
              : "Nothing matches this filter."}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {visible.map((group) => {
              const doc = group.document;
              const isInvoice = doc.kind === "INVOICE";
              const channels = [...new Set(group.deliveries.map((delivery) => delivery.channel))]
                .map((channel) => (channel === "WHATSAPP" ? "WhatsApp" : "PDF"))
                .join(" + ");
              return (
                <button
                  aria-label={`Review ${isInvoice ? "invoice" : "receipt"} sent to ${doc.customerName}`}
                  className="document-row-button"
                  key={group.id}
                  onClick={() => setSelectedGroup(group)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "12px 14px",
                    borderRadius: 12
                  }}
                  type="button"
                >
                  <span style={{ fontSize: 20 }}>{isInvoice ? "📄" : "🧾"}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: "block", fontSize: 14 }}>{doc.customerName}</strong>
                    <small style={{ color: "var(--on-surface-variant)" }}>
                      {isInvoice ? "Invoice" : "Receipt"} · {new Date(group.firstSentAt).toLocaleDateString()} ·{" "}
                      {channels}
                      {group.deliveries.length > 1 ? ` · ${group.deliveries.length} sends` : ""}
                      {doc.customerPhone ? ` · ${doc.customerPhone}` : ""}
                    </small>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <strong style={{ display: "block", fontSize: 14 }}>₦{doc.totalSold.toLocaleString()}</strong>
                    {doc.balance > 0 ? (
                      <small style={{ color: "var(--danger, #c8322c)", fontWeight: 700 }}>
                        ₦{doc.balance.toLocaleString()} owing
                      </small>
                    ) : (
                      <small style={{ color: "var(--primary, #003087)", fontWeight: 700 }}>Paid in full</small>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <DocumentReviewModal
        deliveries={selectedGroup?.deliveries}
        document={selectedGroup?.document ?? null}
        onClose={() => setSelectedGroup(null)}
      />
    </AppShell>
  );
}
