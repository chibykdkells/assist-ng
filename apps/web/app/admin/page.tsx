"use client";

import { useEffect, useState } from "react";
import type {
  AdminReportsListResponse,
  CooperativesOversightListResponse,
  P2PAgreementsOversightListResponse,
  TradeCreditAgreementsOversightListResponse
} from "@assist/shared";
import { AppShell } from "../components/app-shell";
import {
  getAdminOverview,
  listAdminReports,
  listAllCooperativesForOversight,
  listAllP2PAgreementsForOversight,
  listAllTradeCreditAgreementsForOversight,
  type AdminOverview
} from "../lib/api";
import { useSession } from "../lib/session";

export default function AdminPage() {
  const { session } = useSession();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [reports, setReports] = useState<AdminReportsListResponse>({ reports: [] });
  const [coops, setCoops] = useState<CooperativesOversightListResponse>({ cooperatives: [] });
  const [p2p, setP2p] = useState<P2PAgreementsOversightListResponse>({
    agreements: [],
    summary: { activeCount: 0, activeOutstanding: 0, defaultedCount: 0, defaultedOutstanding: 0 }
  });
  const [tc, setTc] = useState<TradeCreditAgreementsOversightListResponse>({
    agreements: [],
    summary: { activeCount: 0, activeOutstanding: 0, defaultedCount: 0, defaultedOutstanding: 0 }
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session || session.user.role !== "PLATFORM_ADMIN") return;
    const token = session.tokens.accessToken;
    Promise.all([
      getAdminOverview(token),
      listAdminReports(token, { status: "OPEN" }),
      listAllCooperativesForOversight(token),
      listAllP2PAgreementsForOversight(token),
      listAllTradeCreditAgreementsForOversight(token)
    ])
      .then(([o, r, c, p, t]) => {
        setOverview(o);
        setReports(r);
        setCoops(c);
        setP2p(p);
        setTc(t);
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load."));
  }, [session]);

  if (session && session.user.role !== "PLATFORM_ADMIN") {
    return (
      <AppShell title="Admin Oversight">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">★</div>
          <div>
            <h3 style={{ margin: 0 }}>You don't have access to this page</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              Admin oversight is restricted to platform administrators.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  const pendingCoops = coops.cooperatives.filter(
    (c) => c.cooperative.verificationStatus === "PENDING_VERIFICATION"
  ).length;

  return (
    <AppShell title="Admin Oversight" subtitle="Platform-wide metrics, queues, and exposure.">
      {error ? <p className="form-error">{error}</p> : null}

      {overview ? (
        <section className="admin-kpi-grid">
          <div className="admin-kpi-card admin-kpi-card--feature">
            <span className="admin-kpi-eyebrow">Registered users</span>
            <strong>{overview.metrics.registeredUsers.toLocaleString()}</strong>
            <span className="admin-kpi-foot">Total accounts on the platform</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-eyebrow">Pending verifications</span>
            <strong>{overview.metrics.pendingVerifications.toLocaleString()}</strong>
            <span className="admin-kpi-foot">Awaiting identity review</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-eyebrow">Active groups</span>
            <strong>{overview.metrics.activeGroups.toLocaleString()}</strong>
            <span className="admin-kpi-foot">Currently collecting</span>
          </div>
        </section>
      ) : null}

      <div className="pp-section">
        <h2 className="pp-section-title">Exposure</h2>
        <div className="admin-exposure-grid">
          <article className="admin-exposure-card">
            <header>
              <span className="admin-exposure-icon" style={{ background: "var(--primary-container)", color: "var(--primary)" }}>↔</span>
              <div>
                <strong>Personal Lending</strong>
                <small>Peer-to-peer agreements</small>
              </div>
            </header>
            <div className="admin-exposure-stats">
              <div>
                <span>Active</span>
                <strong>{p2p.summary.activeCount}</strong>
                <small>₦{p2p.summary.activeOutstanding.toLocaleString()} outstanding</small>
              </div>
              <div className="admin-exposure-divider" />
              <div className={p2p.summary.defaultedCount > 0 ? "admin-exposure-warn" : undefined}>
                <span>Defaulted</span>
                <strong>{p2p.summary.defaultedCount}</strong>
                <small>₦{p2p.summary.defaultedOutstanding.toLocaleString()} outstanding</small>
              </div>
            </div>
          </article>

          <article className="admin-exposure-card">
            <header>
              <span className="admin-exposure-icon" style={{ background: "var(--surface-container)", color: "var(--on-surface)" }}>▤</span>
              <div>
                <strong>Trade Credit</strong>
                <small>Supplier–buyer agreements</small>
              </div>
            </header>
            <div className="admin-exposure-stats">
              <div>
                <span>Active</span>
                <strong>{tc.summary.activeCount}</strong>
                <small>₦{tc.summary.activeOutstanding.toLocaleString()} outstanding</small>
              </div>
              <div className="admin-exposure-divider" />
              <div className={tc.summary.defaultedCount > 0 ? "admin-exposure-warn" : undefined}>
                <span>Defaulted</span>
                <strong>{tc.summary.defaultedCount}</strong>
                <small>₦{tc.summary.defaultedOutstanding.toLocaleString()} outstanding</small>
              </div>
            </div>
          </article>

          <article className="admin-exposure-card">
            <header>
              <span className="admin-exposure-icon" style={{ background: "var(--primary-container)", color: "var(--primary)" }}>◈</span>
              <div>
                <strong>Cooperatives</strong>
                <small>Registered societies</small>
              </div>
            </header>
            <div className="admin-exposure-stats">
              <div>
                <span>Total</span>
                <strong>{coops.cooperatives.length}</strong>
                <small>Across all jurisdictions</small>
              </div>
              <div className="admin-exposure-divider" />
              <div className={pendingCoops > 0 ? "admin-exposure-warn" : undefined}>
                <span>Pending</span>
                <strong>{pendingCoops}</strong>
                <small>Verification queue</small>
              </div>
            </div>
          </article>
        </div>
      </div>

      <div className="pp-section">
        <div className="admin-queue-head">
          <h2 className="pp-section-title" style={{ marginBottom: 0 }}>Open reports queue</h2>
          <span className="groups-count-pill" style={{ minWidth: 32, height: 24, fontSize: 12 }}>
            {reports.reports.length}
          </span>
        </div>
        {reports.reports.length === 0 ? (
          <div className="groups-empty-state">
            <div className="groups-empty-icon">✓</div>
            <div>
              <h3 style={{ margin: 0 }}>Queue is clear</h3>
              <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                No open reports — nice work.
              </p>
            </div>
          </div>
        ) : (
          <div className="reports-history-list">
            {reports.reports.map((report) => (
              <article className="reports-history-card" key={report.id}>
                <div className="reports-history-icon">!</div>
                <div className="reports-history-body">
                  <div className="reports-history-head">
                    <strong>{report.category}</strong>
                    <span className="reports-history-status" style={{ color: "var(--tertiary, #9a6400)" }}>
                      ● {report.status}
                    </span>
                  </div>
                  <p className="reports-history-description">
                    <strong style={{ color: "var(--on-surface)" }}>{report.reporterName}</strong> · {report.description}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
