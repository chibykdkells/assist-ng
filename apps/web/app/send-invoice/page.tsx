"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import { useSession } from "../lib/session";

type LineItem = { id: string; description: string; amount: string };
type DocType = "INVOICE" | "RECEIPT";

/** Normalise a Nigerian number to WhatsApp's international, digits-only form. */
function toWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return digits;
}

function newItem(description = "", amount = ""): LineItem {
  return { id: Math.random().toString(36).slice(2), description, amount };
}

export default function SendInvoicePage() {
  const { session } = useSession();
  const router = useRouter();
  const accountType = accountTypeFromRole(session?.user.role);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [docType, setDocType] = useState<DocType>("INVOICE");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);

  const [businessName, setBusinessName] = useState(
    session ? `${session.user.firstName} ${session.user.lastName}`.trim() : ""
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<LineItem[]>([newItem()]);
  const [amountPaid, setAmountPaid] = useState("");
  const [note, setNote] = useState("Kindly make payment on or before the due date.");

  const total = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [items]
  );
  const paid = Number(amountPaid) || 0;
  const outstanding = Math.max(0, total - paid);
  const isPartial = paid > 0 && paid < total;
  const isReceipt = docType === "RECEIPT";
  const docLabel = isReceipt ? "receipt" : "invoice";

  function onSelectDocType(type: DocType) {
    setDocType(type);
    setNote(type === "RECEIPT" ? "Thank you for your payment." : "Kindly make payment on or before the due date.");
  }

  function setupTradeCredit() {
    const params = new URLSearchParams({
      action: "propose",
      prefillPhone: customerPhone,
      prefillAmount: String(outstanding),
      prefillDesc: `Balance on ${invoiceNumber || docLabel} — ${items.map((i) => i.description).filter(Boolean).join(", ") || "goods supplied"}`,
    });
    router.push(`/trade-credit?${params.toString()}`);
  }

  function onPickFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(typeof reader.result === "string" ? reader.result : null);
      runScan();
    };
    reader.readAsDataURL(file);
  }

  // Mocked OCR: in production this hits a document-recognition service. Here we
  // simulate the recognition delay and populate editable "detected" fields the
  // business then reviews and corrects.
  function runScan() {
    setScanning(true);
    setScanned(false);
    window.setTimeout(() => {
      setInvoiceNumber((current) => current || `${isReceipt ? "RCP" : "INV"}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
      setCustomerName((current) => current || "Adaeze Okonkwo");
      setCustomerPhone((current) => current || "+2348031234567");
      setItems((current) =>
        current.length === 1 && !current[0].description && !current[0].amount
          ? [newItem("Wholesale supply — 12 cartons", "84000"), newItem("Delivery & handling", "6000")]
          : current
      );
      setScanning(false);
      setScanned(true);
    }, 1600);
  }

  function updateItem(id: string, patch: Partial<LineItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  const waNumber = toWhatsAppNumber(customerPhone);
  const messageLines = [
    `*${isReceipt ? "Receipt" : "Invoice"} from ${businessName || "our business"}*`,
    invoiceNumber ? `${isReceipt ? "Receipt" : "Invoice"}: ${invoiceNumber}` : "",
    `Date: ${invoiceDate}`,
    "",
    ...items
      .filter((item) => item.description || item.amount)
      .map((item) => `• ${item.description || "Item"} — ₦${(Number(item.amount) || 0).toLocaleString()}`),
    "",
    paid > 0 ? `Amount paid: ₦${paid.toLocaleString()}` : "",
    outstanding > 0 && paid > 0
      ? `*Balance due: ₦${outstanding.toLocaleString()}*`
      : `*Total: ₦${total.toLocaleString()}*`,
    note ? `\n${note}` : "",
  ].filter((line) => line !== "");
  const waLink = `https://wa.me/${waNumber}?text=${encodeURIComponent(messageLines.join("\n"))}`;
  const canSend = waNumber.length >= 11 && total > 0;

  if (accountType !== "BUSINESS") {
    return (
      <AppShell title="Send Invoice" subtitle="">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">🧾</div>
          <div>
            <h3 style={{ margin: 0 }}>Invoicing is for business accounts</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              Switch to a business account to snap invoices and send them to customers on WhatsApp.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Send Invoice"
      subtitle="Snap an invoice or receipt — we read the details and send a digital copy on WhatsApp."
    >
      <div className="invoice-layout">
        {/* LEFT: capture + edit */}
        <div className="invoice-edit-col">
          <div className="invoice-type-toggle" role="tablist" aria-label="Document type">
            {(["INVOICE", "RECEIPT"] as const).map((type) => (
              <button
                aria-selected={docType === type}
                className={`invoice-type-pill${docType === type ? " active" : ""}`}
                key={type}
                onClick={() => onSelectDocType(type)}
                role="tab"
                type="button"
              >
                {type === "INVOICE" ? "Invoice" : "Receipt"}
              </button>
            ))}
          </div>

          <div className="invoice-capture-card">
            {imageDataUrl ? (
              <div className="invoice-capture-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img alt="Captured invoice" src={imageDataUrl} />
                <button
                  className="pp-pill-button ghost"
                  onClick={() => fileInputRef.current?.click()}
                  type="button"
                >
                  Retake / choose another
                </button>
              </div>
            ) : (
              <button
                className="invoice-capture-dropzone"
                onClick={() => fileInputRef.current?.click()}
                type="button"
              >
                <span className="invoice-capture-icon">📷</span>
                <strong>Snap or upload the {docLabel}</strong>
                <small>We'll read the customer, items, and total automatically.</small>
              </button>
            )}
            <input
              accept="image/*"
              capture="environment"
              hidden
              onChange={onPickFile}
              ref={fileInputRef}
              type="file"
            />
            {scanning ? (
              <div className="alert-banner info" style={{ marginTop: 14, marginBottom: 0 }}>
                <span aria-hidden="true" className="alert-banner-icon">⟳</span>
                <div className="alert-banner-body">
                  <strong>Reading your invoice…</strong>
                  <p>Detecting customer, phone number, line items, and total.</p>
                </div>
              </div>
            ) : scanned ? (
              <div className="alert-banner success" style={{ marginTop: 14, marginBottom: 0 }}>
                <span aria-hidden="true" className="alert-banner-icon">✓</span>
                <div className="alert-banner-body">
                  <strong>Details detected — review and edit below</strong>
                  <p>Confirm the customer's WhatsApp number before sending.</p>
                </div>
              </div>
            ) : null}
          </div>

          <div className="invoice-form-card">
            <h3 className="invoice-form-heading">{isReceipt ? "Receipt details" : "Invoice details"}</h3>
            <div className="invoice-field-grid">
              <label className="invoice-field">
                <span>Business name</span>
                <input onChange={(e) => setBusinessName(e.target.value)} value={businessName} />
              </label>
              <label className="invoice-field">
                <span>{isReceipt ? "Receipt number" : "Invoice number"}</span>
                <input onChange={(e) => setInvoiceNumber(e.target.value)} value={invoiceNumber} />
              </label>
              <label className="invoice-field">
                <span>Customer name</span>
                <input onChange={(e) => setCustomerName(e.target.value)} value={customerName} />
              </label>
              <label className="invoice-field">
                <span>Customer WhatsApp number {scanned ? <em className="invoice-detected">detected</em> : null}</span>
                <input
                  inputMode="tel"
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+2348012345678"
                  value={customerPhone}
                />
              </label>
              <label className="invoice-field">
                <span>Date</span>
                <input onChange={(e) => setInvoiceDate(e.target.value)} type="date" value={invoiceDate} />
              </label>
              <label className="invoice-field">
                <span>{isReceipt ? "Amount paid (₦)" : "Amount already paid (₦, optional)"}</span>
                <input
                  inputMode="numeric"
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder="0"
                  value={amountPaid}
                />
              </label>
            </div>

            <div className="invoice-items">
              <div className="invoice-items-head">
                <span>Item</span>
                <span>Amount (₦)</span>
                <span />
              </div>
              {items.map((item) => (
                <div className="invoice-item-row" key={item.id}>
                  <input
                    onChange={(e) => updateItem(item.id, { description: e.target.value })}
                    placeholder="Description"
                    value={item.description}
                  />
                  <input
                    inputMode="numeric"
                    onChange={(e) => updateItem(item.id, { amount: e.target.value })}
                    placeholder="0"
                    value={item.amount}
                  />
                  <button
                    aria-label="Remove item"
                    className="invoice-item-remove"
                    disabled={items.length === 1}
                    onClick={() => setItems((current) => current.filter((i) => i.id !== item.id))}
                    type="button"
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button className="invoice-add-item" onClick={() => setItems((c) => [...c, newItem()])} type="button">
                + Add item
              </button>
            </div>

            <label className="invoice-field">
              <span>Note to customer</span>
              <input onChange={(e) => setNote(e.target.value)} value={note} />
            </label>
          </div>

          {isPartial ? (
            <div className="invoice-partial-card">
              <div className="invoice-partial-head">
                <span aria-hidden="true">⚠</span>
                <strong>Partial payment detected</strong>
              </div>
              <p>
                Customer paid ₦{paid.toLocaleString()} of ₦{total.toLocaleString()}. ₦{outstanding.toLocaleString()} is
                outstanding.
              </p>
              <button className="invoice-partial-btn" onClick={setupTradeCredit} type="button">
                Set up trade credit for ₦{outstanding.toLocaleString()}
              </button>
            </div>
          ) : null}
        </div>

        {/* RIGHT: live digital invoice + send */}
        <div className="invoice-preview-col">
          <div className="invoice-doc" id="invoice-doc">
            <div className="invoice-doc-head">
              <div>
                <div className="invoice-doc-brand">{businessName || "Your Business"}</div>
                <div className="invoice-doc-sub">Powered by ASSIST NG</div>
              </div>
              <div className="invoice-doc-badge">{docType}</div>
            </div>
            <div className="invoice-doc-meta">
              <div>
                <span>{isReceipt ? "Received from" : "Billed to"}</span>
                <strong>{customerName || "Customer"}</strong>
                <small>{customerPhone || "—"}</small>
              </div>
              <div style={{ textAlign: "right" }}>
                <span>{invoiceNumber || "—"}</span>
                <small>{invoiceDate}</small>
              </div>
            </div>
            <div className="invoice-doc-items">
              {items
                .filter((item) => item.description || item.amount)
                .map((item) => (
                  <div className="invoice-doc-item" key={item.id}>
                    <span>{item.description || "Item"}</span>
                    <strong>₦{(Number(item.amount) || 0).toLocaleString()}</strong>
                  </div>
                ))}
              {items.every((item) => !item.description && !item.amount) ? (
                <div className="invoice-doc-item invoice-doc-empty">
                  <span>No items yet</span>
                  <strong>₦0</strong>
                </div>
              ) : null}
              {paid > 0 ? (
                <div className="invoice-doc-item invoice-doc-empty">
                  <span>Amount paid</span>
                  <strong>₦{paid.toLocaleString()}</strong>
                </div>
              ) : null}
            </div>
            <div className="invoice-doc-total">
              <span>{outstanding > 0 && paid > 0 ? "Balance due" : isReceipt ? "Total paid" : "Total due"}</span>
              <strong>₦{(outstanding > 0 && paid > 0 ? outstanding : total).toLocaleString()}</strong>
            </div>
            {note ? <p className="invoice-doc-note">{note}</p> : null}
          </div>

          <div className="invoice-send-bar">
            <a
              aria-disabled={!canSend}
              className={`pp-pill-button primary invoice-send-btn${canSend ? "" : " is-disabled"}`}
              href={canSend ? waLink : undefined}
              onClick={(e) => { if (!canSend) e.preventDefault(); }}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span aria-hidden="true">🟢</span> Send via WhatsApp
            </a>
            <button className="pp-pill-button ghost" onClick={() => window.print()} type="button">
              Print / Save PDF
            </button>
          </div>
          {!canSend ? (
            <p className="invoice-send-hint">
              Add a valid customer WhatsApp number and at least one item to enable sending.
            </p>
          ) : (
            <p className="invoice-send-hint">
              Opens WhatsApp to <strong>+{waNumber}</strong> with the {docLabel} ready to send as a message.
            </p>
          )}
          <p className="invoice-fineprint">
            Delivery is via WhatsApp link — no {docLabel} data leaves your device except the message you send.
            {isPartial ? (
              <button className="invoice-fineprint-link" onClick={setupTradeCredit} type="button">
                Turn the ₦{outstanding.toLocaleString()} balance into trade credit →
              </button>
            ) : (
              <Link href="/trade-credit" style={{ color: "var(--primary)", fontWeight: 700, marginLeft: 4 }}>
                Offer this as trade credit instead →
              </Link>
            )}
          </p>
        </div>
      </div>
    </AppShell>
  );
}
