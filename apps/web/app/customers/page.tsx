"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { CustomerSource, CustomersListResponse, PublicBusinessCustomer } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { listCustomers } from "../lib/api";
import { useSession } from "../lib/session";

const SOURCE_LABEL: Record<CustomerSource, string> = {
  MANUAL: "Added manually",
  INVOICE: "From invoice",
  INVOICE_SCAN: "From scan",
  TRADE_CREDIT: "From credit sale"
};

function initialsFor(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "C"
  );
}

function invoiceHref(customer: PublicBusinessCustomer) {
  const params = new URLSearchParams({
    customerName: customer.name,
    customerPhone: customer.phone
  });
  return `/send-invoice?${params.toString()}`;
}

export default function CustomersPage() {
  const { session } = useSession();
  const [data, setData] = useState<CustomersListResponse>({ customers: [] });
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    listCustomers(session.tokens.accessToken)
      .then(setData)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load customers."));
  }, [session]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.customers;
    return data.customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(q) ||
        customer.phone.includes(q) ||
        (customer.email ?? "").toLowerCase().includes(q)
    );
  }, [data.customers, query]);

  return (
    <AppShell
      title="Customers"
      subtitle="Every customer captured from invoices, receipts, and trade credit."
      actions={
        <Link className="pp-pill-button primary" href="/send-invoice">
          New invoice
        </Link>
      }
    >
      {error ? <p className="form-error">{error}</p> : null}

      <div className="reports-stats">
        <div className="reports-stat">
          <span>Total customers</span>
          <strong>{data.customers.length}</strong>
        </div>
        <div className="reports-stat">
          <span>Invoice captured</span>
          <strong>{data.customers.filter((customer) => customer.source === "INVOICE" || customer.source === "INVOICE_SCAN").length}</strong>
        </div>
        <div className="reports-stat">
          <span>Credit sales</span>
          <strong>{data.customers.filter((customer) => customer.source === "TRADE_CREDIT").length}</strong>
        </div>
      </div>

      <div className="pp-section">
        <input
          aria-label="Search customers"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, phone, or email"
          style={{
            width: "100%",
            marginBottom: 16,
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid var(--outline-variant)",
            fontSize: 14
          }}
          value={query}
        />

        {visible.length === 0 ? (
          <p style={{ color: "var(--on-surface-variant)", padding: "24px 0", textAlign: "center" }}>
            {data.customers.length === 0
              ? "Your customer book fills itself when you send invoices, receipts, or trade credit."
              : "No customer matches that search."}
          </p>
        ) : (
          <div className="pp-grid">
            {visible.map((customer) => (
              <article className="pp-card" key={customer.id}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
                  <span className="cat-badge food">{initialsFor(customer.name)}</span>
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ margin: 0, fontSize: 16 }}>{customer.name}</h3>
                    <small style={{ color: "var(--on-surface-variant)" }}>{SOURCE_LABEL[customer.source]}</small>
                  </div>
                </div>
                <div style={{ display: "grid", gap: 6, marginBottom: 14, color: "var(--on-surface-variant)", fontSize: 13 }}>
                  <span>{customer.phone}</span>
                  {customer.email ? <span>{customer.email}</span> : null}
                  <span>Updated {new Date(customer.updatedAt).toLocaleDateString()}</span>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Link className="pp-pill-button primary" href={invoiceHref(customer)}>
                    New invoice
                  </Link>
                  <a
                    className="pp-pill-button ghost"
                    href={`https://wa.me/${customer.phone.replace(/\D/g, "")}`}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    WhatsApp
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
