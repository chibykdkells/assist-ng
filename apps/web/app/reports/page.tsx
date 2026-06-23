"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { reportCategories, type ReportCategory, type ReportsMineListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { createReport, listMyReports } from "../lib/api";
import { useSession } from "../lib/session";

const categoryMeta: Record<ReportCategory, { label: string; icon: string; hint: string }> = {
  FRAUD: { label: "Fraud", icon: "⚠", hint: "Suspected scam, impersonation, or stolen funds." },
  PAYMENT_DISPUTE: { label: "Payment dispute", icon: "₦", hint: "Disagreement about a contribution, payout, or repayment." },
  HARASSMENT: { label: "Harassment", icon: "✋", hint: "Threats, abuse, or repeated unwanted contact." },
  MISCONDUCT: { label: "Misconduct", icon: "!", hint: "Group or cooperative rules being broken." },
  OTHER: { label: "Other", icon: "?", hint: "Anything else you want our team to review." },
};

function statusTone(status: string) {
  if (status === "RESOLVED") return { color: "var(--primary)", label: "Resolved" };
  if (status === "OPEN") return { color: "var(--tertiary, #9a6400)", label: "Open" };
  if (status === "UNDER_REVIEW") return { color: "var(--tertiary, #9a6400)", label: "Under review" };
  return { color: "var(--on-surface-variant)", label: status };
}

export default function ReportsPage() {
  const { session } = useSession();
  const [data, setData] = useState<ReportsMineListResponse>({ reports: [] });
  const [category, setCategory] = useState<ReportCategory>("OTHER");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reload() {
    if (!session) return;
    setData(await listMyReports(session.tokens.accessToken));
  }

  useEffect(() => {
    if (!session) return;
    reload().catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  async function onFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createReport(session.tokens.accessToken, { category, description: description.trim() });
      setDescription("");
      await reload();
      setNotice("Report filed. You'll be notified once it's reviewed.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to file report.");
    } finally {
      setBusy(false);
    }
  }

  const stats = useMemo(() => {
    const out = { open: 0, review: 0, resolved: 0 };
    for (const report of data.reports) {
      if (report.status === "RESOLVED") out.resolved += 1;
      else if (report.status === "UNDER_REVIEW") out.review += 1;
      else out.open += 1;
    }
    return out;
  }, [data.reports]);

  return (
    <AppShell title="My Reports" subtitle="File a complaint or compliance concern. We handle every report.">
      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="wallet-notice">✓ {notice}</p> : null}

      <div className="reports-stats">
        <div className="reports-stat">
          <span>Open</span>
          <strong>{stats.open}</strong>
        </div>
        <div className="reports-stat">
          <span>Under review</span>
          <strong>{stats.review}</strong>
        </div>
        <div className="reports-stat">
          <span>Resolved</span>
          <strong>{stats.resolved}</strong>
        </div>
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">File a new report</h2>
        <form className="reports-form" onSubmit={onFile}>
          <div className="reports-category-grid" role="radiogroup" aria-label="Report category">
            {reportCategories.map((cat) => {
              const meta = categoryMeta[cat] ?? { label: cat, icon: "?", hint: "" };
              const selected = category === cat;
              return (
                <button
                  aria-checked={selected}
                  className={`reports-category-card${selected ? " selected" : ""}`}
                  key={cat}
                  onClick={() => setCategory(cat)}
                  role="radio"
                  type="button"
                >
                  <span className="reports-category-icon">{meta.icon}</span>
                  <strong>{meta.label}</strong>
                  <small>{meta.hint}</small>
                </button>
              );
            })}
          </div>

          <label className="reports-textarea-field">
            <span>What happened?</span>
            <textarea
              minLength={10}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Share as much detail as you're comfortable with. Minimum 10 characters."
              required
              rows={5}
              value={description}
            />
            <small>{description.length} character{description.length === 1 ? "" : "s"}</small>
          </label>

          <button className="pp-pill-button primary" disabled={busy || description.trim().length < 10} type="submit">
            {busy ? "Filing…" : "File report"}
          </button>
        </form>
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">History</h2>
        {data.reports.length === 0 ? (
          <div className="groups-empty-state">
            <div className="groups-empty-icon">!</div>
            <div>
              <h3 style={{ margin: 0 }}>No reports filed yet</h3>
              <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                Use the form above to file your first report. Every report is reviewed by the compliance team.
              </p>
            </div>
          </div>
        ) : (
          <div className="reports-history-list">
            {data.reports.map((report) => {
              const meta = categoryMeta[report.category as ReportCategory] ?? {
                label: report.category,
                icon: "!",
                hint: "",
              };
              const tone = statusTone(report.status);
              return (
                <article className="reports-history-card" key={report.id}>
                  <div className="reports-history-icon">{meta.icon}</div>
                  <div className="reports-history-body">
                    <div className="reports-history-head">
                      <strong>{meta.label}</strong>
                      <span className="reports-history-status" style={{ color: tone.color }}>
                        ● {tone.label}
                      </span>
                    </div>
                    <p className="reports-history-description">{report.description}</p>
                    {report.resolutionNotes ? (
                      <div className="reports-history-resolution">
                        <span>Resolution</span>
                        <p>{report.resolutionNotes}</p>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
