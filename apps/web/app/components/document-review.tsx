"use client";

import type { PublicBusinessDocument } from "@assist/shared";

function documentTotalLabel(doc: PublicBusinessDocument) {
  if (doc.balance > 0) return "Balance due";
  return doc.kind === "RECEIPT" ? "Total paid" : "Paid in full";
}

function itemAmount(item: PublicBusinessDocument["items"][number]) {
  const quantity = Number(item.quantity) || 1;
  const unitCost = Number(item.unitCost) || 0;
  return quantity * unitCost;
}

export function DocumentReviewModal({
  document,
  deliveries,
  onClose,
  onDuplicate
}: {
  document: PublicBusinessDocument | null;
  deliveries?: PublicBusinessDocument[];
  onClose: () => void;
  onDuplicate?: (document: PublicBusinessDocument) => void;
}) {
  if (!document) return null;

  const isInvoice = document.kind === "INVOICE";
  const deliveryHistory = deliveries?.length ? deliveries : [document];

  return (
    <div className="review-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        aria-label={`${isInvoice ? "Invoice" : "Receipt"} sent to ${document.customerName}`}
        aria-modal="true"
        className="review-panel"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="review-panel-head">
          <div>
            <p className="eyebrow">{isInvoice ? "Invoice" : "Receipt"}</p>
            <h2>{document.customerName}</h2>
            <small>
              First sent {new Date(deliveryHistory[deliveryHistory.length - 1].createdAt).toLocaleString()} ·{" "}
              {deliveryHistory.length} delivery{deliveryHistory.length === 1 ? "" : "ies"}
            </small>
          </div>
          <button aria-label="Close document review" className="app-icon-button" onClick={onClose} type="button">
            x
          </button>
        </header>

        <div className="review-meta-grid">
          <div>
            <span>Phone</span>
            <strong>{document.customerPhone || "Not captured"}</strong>
          </div>
          <div>
            <span>Email</span>
            <strong>{document.customerEmail || "Not captured"}</strong>
          </div>
          <div>
            <span>Amount paid</span>
            <strong>₦{document.amountPaid.toLocaleString()}</strong>
          </div>
          <div>
            <span>{documentTotalLabel(document)}</span>
            <strong>₦{(document.balance > 0 ? document.balance : document.totalSold).toLocaleString()}</strong>
          </div>
        </div>

        <div className="review-delivery-list">
          <span>Sent history</span>
          {deliveryHistory.map((delivery) => (
            <div className="review-delivery-row" key={delivery.id}>
              <strong>{delivery.channel === "WHATSAPP" ? "WhatsApp message" : "PDF"}</strong>
              <small>{new Date(delivery.createdAt).toLocaleString()}</small>
            </div>
          ))}
        </div>

        <p className="review-immutable-note">
          Sent copies are locked for trust. Duplicate this document to create and send a corrected version.
        </p>

        <div className="review-items">
          <div className="review-items-head">
            <span>Item sent</span>
            <span>Qty</span>
            <span>Unit</span>
            <span>Total</span>
          </div>
          {document.items.length > 0 ? (
            document.items.map((item, index) => (
              <div className="review-item-row" key={`${item.description}-${index}`}>
                <span>{item.description || "Item"}</span>
                <span>{item.quantity || "1"}</span>
                <span>₦{(Number(item.unitCost) || 0).toLocaleString()}</span>
                <strong>₦{itemAmount(item).toLocaleString()}</strong>
              </div>
            ))
          ) : (
            <div className="review-item-row">
              <span>Document total</span>
              <span>1</span>
              <span>₦{document.totalSold.toLocaleString()}</span>
              <strong>₦{document.totalSold.toLocaleString()}</strong>
            </div>
          )}
        </div>

        <footer className="review-actions">
          {document.customerPhone ? (
            <a
              className="pp-pill-button ghost"
              href={`https://wa.me/${document.customerPhone.replace(/\D/g, "")}`}
              rel="noopener noreferrer"
              target="_blank"
            >
              WhatsApp customer
            </a>
          ) : null}
          {onDuplicate ? (
            <button className="pp-pill-button primary" onClick={() => onDuplicate(document)} type="button">
              Duplicate as new
            </button>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
