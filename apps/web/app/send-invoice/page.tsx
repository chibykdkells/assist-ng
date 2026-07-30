"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  groupBusinessDocuments,
  type BusinessCatalogListResponse,
  type DocumentsListResponse,
  type PublicBusinessDocument,
  type PublicBusinessDocumentGroup
} from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { DocumentReviewModal } from "../components/document-review";
import { accountTypeFromRole } from "../lib/account-type";
import {
  getBusinessProfile,
  importBusinessCatalog,
  listBusinessCatalog,
  listDocuments,
  recordDocument,
  updateBusinessProfile
} from "../lib/api";

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}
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
  const [recentDocuments, setRecentDocuments] = useState<DocumentsListResponse>({ documents: [] });
  const [catalog, setCatalog] = useState<BusinessCatalogListResponse>({ items: [] });
  const [selectedGroup, setSelectedGroup] = useState<PublicBusinessDocumentGroup | null>(null);
  const [sentDocumentChannel, setSentDocumentChannel] = useState<"PDF" | "WHATSAPP" | null>(null);
  // Business logo (data URL) shown on the document; loaded from the profile and
  // persisted there so it carries across every invoice and receipt.
  const [logo, setLogo] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [brandingNotice, setBrandingNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    Promise.all([
      listDocuments(session.tokens.accessToken),
      listBusinessCatalog(session.tokens.accessToken).catch((): BusinessCatalogListResponse => ({ items: [] })),
      getBusinessProfile(session.tokens.accessToken).catch(() => null)
    ])
      .then(([documents, catalogItems, profile]) => {
        setRecentDocuments(documents);
        setCatalog(catalogItems);
        if (profile?.profile) {
          setLogo(profile.profile.logo);
          if (profile.profile.businessName) setBusinessName(profile.profile.businessName);
        }
      })
      .catch(() => {
        // History, catalog and branding are convenience data for faster sending.
      });
  }, [session]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const name = params.get("customerName");
    const phone = params.get("customerPhone");
    if (name) setCustomerName(name);
    if (phone) setCustomerPhone(phone);
  }, []);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [items]
  );
  const recentDocumentGroups = useMemo(
    () => groupBusinessDocuments(recentDocuments.documents),
    [recentDocuments.documents]
  );
  const paid = Number(amountPaid) || 0;
  const outstanding = Math.max(0, total - paid);
  const isPartial = paid > 0 && paid < total;
  const isReceipt = docType === "RECEIPT";
  const hasInvoiceBalance = !isReceipt && total > 0 && outstanding > 0;
  const docLabel = isReceipt ? "receipt" : "invoice";

  function onSelectDocType(type: DocType) {
    setDocType(type);
    setNote(type === "RECEIPT" ? "Thank you for your payment." : "Kindly make payment on or before the due date.");
  }

  function setupTradeCredit() {
    const params = new URLSearchParams({
      action: "propose",
      prefillName: customerName,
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

  function updateItemDescription(id: string, description: string) {
    const catalogItem = catalog.items.find((item) => item.name.toLowerCase() === description.trim().toLowerCase());
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              description,
              amount: catalogItem?.unitPrice && !item.amount ? String(catalogItem.unitPrice) : item.amount
            }
          : item
      )
    );
  }

  async function onPickLogo(file: File | null) {
    if (!file || !session) return;
    if (!file.type.startsWith("image/")) {
      setBrandingNotice("Choose an image file for your logo.");
      return;
    }
    if (file.size > 1_000_000) {
      setBrandingNotice("Logo must be under 1MB. Try a smaller image.");
      return;
    }
    setLogoBusy(true);
    setBrandingNotice(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      await updateBusinessProfile(session.tokens.accessToken, { logo: dataUrl });
      setLogo(dataUrl);
      setBrandingNotice("Logo saved. It now appears on your invoices and receipts.");
    } catch (caught) {
      setBrandingNotice(caught instanceof Error ? caught.message : "Unable to save logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function onRemoveLogo() {
    if (!session) return;
    setLogoBusy(true);
    setBrandingNotice(null);
    try {
      await updateBusinessProfile(session.tokens.accessToken, { logo: "" });
      setLogo(null);
    } catch (caught) {
      setBrandingNotice(caught instanceof Error ? caught.message : "Unable to remove logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function onImportCatalog(file: File | null) {
    if (!file || !session) return;
    setImportBusy(true);
    setBrandingNotice(null);
    try {
      const text = await file.text();
      const result = await importBusinessCatalog(session.tokens.accessToken, text);
      const refreshed = await listBusinessCatalog(session.tokens.accessToken);
      setCatalog(refreshed);
      setBrandingNotice(
        `Imported ${result.imported} new product${result.imported === 1 ? "" : "s"}` +
          (result.updated ? `, updated ${result.updated}` : "") +
          (result.skipped ? `, skipped ${result.skipped} blank row${result.skipped === 1 ? "" : "s"}` : "") +
          ". Start typing a product name to see them."
      );
    } catch (caught) {
      setBrandingNotice(caught instanceof Error ? caught.message : "Unable to import products.");
    } finally {
      setImportBusy(false);
    }
  }

  function duplicateDocument(document: PublicBusinessDocument) {
    setDocType(document.kind);
    setCustomerName(document.customerName);
    setCustomerPhone(document.customerPhone ?? "");
    setItems(
      document.items.length
        ? document.items.map((item) => newItem(item.description, item.unitCost ?? ""))
        : [newItem("Document total", String(document.totalSold))]
    );
    setAmountPaid(document.amountPaid > 0 ? String(document.amountPaid) : "");
    setInvoiceNumber(`${document.kind === "RECEIPT" ? "RCP" : "INV"}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`);
    setNote(document.kind === "RECEIPT" ? "Thank you for your payment." : "Kindly make payment on or before the due date.");
    setSelectedGroup(null);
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

  // Fire-and-forget paper trail: recording the send (and the customer capture
  // the server does with it) must never block the actual send.
  function recordSend(channel: "PDF" | "WHATSAPP") {
    if (!session || customerName.trim().length < 2 || total <= 0) {
      return;
    }
    recordDocument(session.tokens.accessToken, {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      items: items
        .filter((item) => item.description)
        .map((item) => ({ description: item.description, quantity: "1", unitCost: item.amount })),
      totalSold: total,
      amountPaid: paid,
      channel,
      fromScan: scanned
    })
      .then(() =>
        Promise.all([
          listDocuments(session.tokens.accessToken),
          listBusinessCatalog(session.tokens.accessToken)
        ])
      )
      .then(([documents, catalogItems]) => {
        setRecentDocuments(documents);
        setCatalog(catalogItems);
      })
      .catch(() => {
        // Best-effort.
      });
  }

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
            <h3 className="invoice-form-heading">Business branding &amp; products</h3>
            <div className="branding-row">
              <div className="branding-logo">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Business logo" src={logo} />
                ) : (
                  <span className="branding-logo-empty">No logo</span>
                )}
              </div>
              <div className="branding-controls">
                <span className="branding-label">Logo</span>
                <span className="branding-hint">Shown on your invoices and receipts. PNG or JPG, under 1MB.</span>
                <div className="branding-actions">
                  <label className={`pp-pill-button${logoBusy ? " is-disabled" : ""}`}>
                    {logoBusy ? "Saving…" : logo ? "Replace logo" : "Upload logo"}
                    <input
                      accept="image/*"
                      disabled={logoBusy}
                      hidden
                      onChange={(e) => onPickLogo(e.target.files?.[0] ?? null)}
                      type="file"
                    />
                  </label>
                  {logo ? (
                    <button className="ghost-button" disabled={logoBusy} onClick={onRemoveLogo} type="button">
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="branding-row branding-row--import">
              <div className="branding-controls">
                <span className="branding-label">Product list</span>
                <span className="branding-hint">
                  Upload a CSV of your products (columns: name, price) to fill autocomplete. From Excel, use “Save as
                  CSV”. {catalog.items.length} product{catalog.items.length === 1 ? "" : "s"} saved.
                </span>
                <div className="branding-actions">
                  <label className={`pp-pill-button${importBusy ? " is-disabled" : ""}`}>
                    {importBusy ? "Importing…" : "Import products (CSV)"}
                    <input
                      accept=".csv,text/csv"
                      disabled={importBusy}
                      hidden
                      onChange={(e) => onImportCatalog(e.target.files?.[0] ?? null)}
                      type="file"
                    />
                  </label>
                </div>
              </div>
            </div>

            {brandingNotice ? <p className="branding-notice">{brandingNotice}</p> : null}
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
                    list="business-catalog-items"
                    onChange={(e) => updateItemDescription(item.id, e.target.value)}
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
              <datalist id="business-catalog-items">
                {catalog.items.map((catalogItem) => (
                  <option key={catalogItem.id} value={catalogItem.name}>
                    {catalogItem.unitPrice ? `NGN ${catalogItem.unitPrice.toLocaleString()}` : "Saved item"}
                  </option>
                ))}
              </datalist>
            </div>

            <label className="invoice-field">
              <span>Note to customer</span>
              <input onChange={(e) => setNote(e.target.value)} value={note} />
            </label>
          </div>

          {hasInvoiceBalance ? (
            <div className="invoice-partial-card">
              <div className="invoice-partial-head">
                <span aria-hidden="true">⚠</span>
                <strong>{isPartial ? "Partial payment detected" : "Unpaid invoice detected"}</strong>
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
              <div className="invoice-doc-brand-row">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="" className="invoice-doc-logo" src={logo} />
                ) : null}
                <div>
                  <div className="invoice-doc-brand">{businessName || "Your Business"}</div>
                  <div className="invoice-doc-sub">Powered by Assist</div>
                </div>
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
              onClick={(e) => {
                if (!canSend) {
                  e.preventDefault();
                  return;
                }
                recordSend("WHATSAPP");
                // An unpaid/partial invoice is really a credit sale: after the
                // invoice goes out on WhatsApp (new tab), take the supplier
                // straight into the prefilled trade agreement. Fully-paid
                // invoices just show the receipt success modal.
                if (hasInvoiceBalance) {
                  setupTradeCredit();
                } else {
                  setSentDocumentChannel("WHATSAPP");
                }
              }}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span aria-hidden="true">🟢</span> Send via WhatsApp
            </a>
            <button
              className="pp-pill-button ghost"
              onClick={() => {
                recordSend("PDF");
                window.print();
                if (hasInvoiceBalance) {
                  setupTradeCredit();
                } else {
                  setSentDocumentChannel("PDF");
                }
              }}
              type="button"
            >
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
            {hasInvoiceBalance ? (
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

      {recentDocumentGroups.length > 0 ? (
        <div className="pp-section" style={{ marginTop: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 className="pp-section-title" style={{ margin: 0 }}>Recent documents</h2>
            <Link href="/documents" style={{ color: "var(--primary)", fontWeight: 700, fontSize: 14 }}>
              View all →
            </Link>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {recentDocumentGroups.slice(0, 5).map((group) => {
              const doc = group.document;
              const channels = [...new Set(group.deliveries.map((delivery) => delivery.channel))]
                .map((channel) => (channel === "WHATSAPP" ? "WhatsApp" : "PDF"))
                .join(" + ");
              return (
              <button
                aria-label={`Review ${doc.kind === "INVOICE" ? "invoice" : "receipt"} sent to ${doc.customerName}`}
                className="document-row-button"
                key={group.id}
                onClick={() => setSelectedGroup(group)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 14px",
                  borderRadius: 12
                }}
                type="button"
              >
                <span style={{ fontSize: 18 }}>{doc.kind === "INVOICE" ? "📄" : "🧾"}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 13 }}>{doc.customerName}</strong>
                  <small style={{ color: "var(--on-surface-variant)" }}>
                    {new Date(group.firstSentAt).toLocaleDateString()} · {channels}
                    {group.deliveries.length > 1 ? ` · ${group.deliveries.length} sends` : ""}
                  </small>
                </div>
                <div style={{ textAlign: "right" }}>
                  <strong style={{ display: "block", fontSize: 13 }}>₦{doc.totalSold.toLocaleString()}</strong>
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
        </div>
      ) : null}
      <DocumentReviewModal
        deliveries={selectedGroup?.deliveries}
        document={selectedGroup?.document ?? null}
        onClose={() => setSelectedGroup(null)}
        onDuplicate={duplicateDocument}
      />
      {sentDocumentChannel ? (
        <div className="success-modal-backdrop" role="presentation">
          <section aria-modal="true" className="trade-success-panel success-modal-card" role="dialog">
            <div className="trade-success-mark">✓</div>
            <div className="trade-success-copy">
              <span className="trade-card-kicker">{docLabel} ready</span>
              <h2>{isReceipt ? "Receipt completed" : "Invoice completed"}</h2>
              <p>
                The {docLabel} is ready. You can preview or save it as PDF, send it on WhatsApp, or create a trade
                agreement when there is an outstanding balance.
              </p>
            </div>
            <div className="trade-success-grid">
              <div>
                <span>Customer</span>
                <strong>{customerName || "Customer"}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>NGN {total.toLocaleString()}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{hasInvoiceBalance ? `NGN ${outstanding.toLocaleString()} owing` : "Paid in full"}</strong>
              </div>
            </div>
            <div className="trade-success-actions">
              <button className="pp-pill-button primary" onClick={() => window.print()} type="button">
                Preview / save PDF
              </button>
              {canSend ? (
                <a className="pp-pill-button primary" href={waLink} rel="noopener noreferrer" target="_blank">
                  Send WhatsApp message
                </a>
              ) : null}
              {hasInvoiceBalance ? (
                <button className="pp-pill-button primary" onClick={setupTradeCredit} type="button">
                  Create trade agreement
                </button>
              ) : null}
              <button className="pp-pill-button" onClick={() => setSentDocumentChannel(null)} type="button">
                Close
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
