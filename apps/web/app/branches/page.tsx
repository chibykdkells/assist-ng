"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import {
  approveCredit,
  createBranch,
  createBusinessStaff,
  getBusinessActivity,
  getBusinessReport,
  listBranches,
  listBusinessStaff,
  listCreditApprovals,
  rejectCredit,
  setBusinessStaffActive,
  updateBranch,
  type BranchReport,
  type BusinessActivityEvent,
  type BusinessBranch,
  type BusinessReport,
  type BusinessStaffMember,
  type PendingApprovalAgreement
} from "../lib/api";
import { useSession } from "../lib/session";

const naira = (value: number) => `₦${Math.round(value).toLocaleString()}`;

/**
 * Headline metrics only. The full seven-metric breakdown used to be printed for
 * every branch at once, which buried the two numbers an owner actually scans
 * for — what's owed and what's late — under five they rarely need.
 */
const headlineMetrics = (b: BranchReport) => [
  { label: "Credit outstanding", value: naira(b.creditOutstanding) },
  { label: "Overdue", value: naira(b.creditOverdue), alert: b.creditOverdue > 0 }
];

const detailMetrics = (b: BranchReport) => [
  { label: "Customers", value: String(b.customers) },
  { label: "Staff", value: String(b.staff) },
  { label: "Sales issued", value: naira(b.salesTotal) },
  { label: "Invoices outstanding", value: naira(b.invoicesOutstanding) },
  { label: "Credit issued", value: `${b.creditIssuedCount} · ${naira(b.creditIssuedAmount)}` }
];

type Tab = "overview" | "branches" | "staff" | "activity";

export default function BranchesPage() {
  const { session } = useSession();
  const isBusiness = accountTypeFromRole(session?.user.role) === "BUSINESS";

  const [report, setReport] = useState<BusinessReport | null>(null);
  const [branches, setBranches] = useState<BusinessBranch[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [staff, setStaff] = useState<BusinessStaffMember[]>([]);
  const [approvals, setApprovals] = useState<PendingApprovalAgreement[]>([]);
  const [activity, setActivity] = useState<BusinessActivityEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>("overview");
  const [expandedBranch, setExpandedBranch] = useState<string | null>(null);
  const [addBranchOpen, setAddBranchOpen] = useState(false);
  const [addStaffOpen, setAddStaffOpen] = useState(false);

  const [branchForm, setBranchForm] = useState({ name: "", code: "", creditLimit: "" });
  const [limitEdits, setLimitEdits] = useState<Record<string, string>>({});
  const [staffForm, setStaffForm] = useState({
    firstName: "",
    lastName: "",
    contactPhone: "",
    password: "",
    branchId: "",
    role: "CASHIER" as "MANAGER" | "CASHIER"
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [newLogin, setNewLogin] = useState<string | null>(null);

  const token = session?.tokens.accessToken;

  const reload = useCallback(async () => {
    if (!token) return;
    try {
      const [rep, br, act] = await Promise.all([getBusinessReport(token), listBranches(token), getBusinessActivity(token)]);
      setReport(rep);
      setBranches(br.branches);
      setCanManage(br.canManage);
      setActivity(act.events);
      setLimitEdits(Object.fromEntries(br.branches.map((b) => [b.id, b.creditLimit == null ? "" : String(b.creditLimit)])));
      if (br.canManage) {
        const [st, ap] = await Promise.all([listBusinessStaff(token), listCreditApprovals(token)]);
        setStaff(st.staff);
        setApprovals(ap.agreements);
        setStaffForm((prev) => ({ ...prev, branchId: prev.branchId || br.branches[0]?.id || "" }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load branch data.");
    }
  }, [token]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!addBranchOpen && !addStaffOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAddBranchOpen(false);
      setAddStaffOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [addBranchOpen, addStaffOpen]);

  async function run(action: () => Promise<void>, successMsg?: string) {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      if (successMsg) setNotice(successMsg);
      await reload();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateBranch(event: FormEvent) {
    event.preventDefault();
    if (!token || branchForm.name.trim().length < 2) return;
    const limit = branchForm.creditLimit.trim();
    await run(async () => {
      await createBranch(token, {
        name: branchForm.name.trim(),
        code: branchForm.code.trim() || undefined,
        creditLimit: limit === "" ? null : Number(limit)
      });
      setBranchForm({ name: "", code: "", creditLimit: "" });
      setAddBranchOpen(false);
    }, "Branch added.");
  }

  async function onSaveLimit(branch: BusinessBranch) {
    if (!token) return;
    const raw = (limitEdits[branch.id] ?? "").trim();
    await run(async () => {
      await updateBranch(token, branch.id, {
        name: branch.name,
        code: branch.code ?? undefined,
        address: branch.address ?? undefined,
        creditLimit: raw === "" ? null : Number(raw)
      });
    }, `${branch.name} credit limit updated.`);
  }

  async function onCreateStaff(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    if (!staffForm.branchId || staffForm.password.length < 8) {
      setNotice("Pick a branch and set a password of at least 8 characters.");
      return;
    }
    setNewLogin(null);
    await run(async () => {
      const result = await createBusinessStaff(token, {
        firstName: staffForm.firstName.trim(),
        lastName: staffForm.lastName.trim(),
        contactPhone: staffForm.contactPhone.trim() || undefined,
        password: staffForm.password,
        branchId: staffForm.branchId,
        role: staffForm.role
      });
      setNewLogin(result.loginId);
      setStaffForm((prev) => ({ ...prev, firstName: "", lastName: "", contactPhone: "", password: "" }));
      setAddStaffOpen(false);
    }, "Staff login created — share the login ID and password below.");
  }

  const leaderboard = useMemo(() => {
    if (!report) return [];
    return [...report.branches]
      .map((b) => ({ name: b.branchName, volume: b.salesTotal + b.creditIssuedAmount, overdue: b.creditOverdue }))
      .sort((a, b) => b.volume - a.volume);
  }, [report]);

  if (!isBusiness) {
    return (
      <AppShell title="Branches" subtitle="">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">▤</div>
          <div>
            <h3 style={{ margin: 0 }}>Branches are for business accounts</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              Register your business to run multiple branches under one account.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "overview", label: "Overview" },
    { id: "branches", label: "Branches", badge: report?.branches.length },
    ...(canManage ? [{ id: "staff" as Tab, label: "Staff", badge: staff.length }] : []),
    { id: "activity", label: "Activity" }
  ];

  return (
    <AppShell
      title="Branches"
      subtitle={canManage ? "Every branch's performance, and your staff." : "Your branch at a glance."}
      actions={
        canManage && tab === "branches" ? (
          <button className="pp-pill-button primary" onClick={() => setAddBranchOpen(true)} type="button">
            + Add branch
          </button>
        ) : canManage && tab === "staff" ? (
          <button className="pp-pill-button primary" onClick={() => setAddStaffOpen(true)} type="button">
            + Add staff
          </button>
        ) : undefined
      }
    >
      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="form-success">{notice}</p> : null}

      {/* Approvals jump the tabs: money is blocked until the owner acts, so this
          is the one thing that shouldn't wait behind a click. */}
      {canManage && approvals.length > 0 ? (
        <div className="approval-banner">
          <div className="approval-banner-head">
            <strong>
              {approvals.length} credit request{approvals.length === 1 ? "" : "s"} awaiting you
            </strong>
            <span>Staff can't issue this credit until you decide.</span>
          </div>
          <div className="approval-banner-list">
            {approvals.map((a) => (
              <div className="approval-row" key={a.id}>
                <div className="approval-row-copy">
                  <strong>
                    {naira(a.creditAmount)} · {a.buyerName}
                  </strong>
                  <small>
                    {a.goodsDescription} · due {new Date(a.dueAt).toLocaleDateString()}
                  </small>
                </div>
                <div className="approval-row-actions">
                  <button
                    className="pp-pill-button primary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await approveCredit(token!, a.id);
                      }, "Approved — the buyer has been notified.")
                    }
                    type="button"
                  >
                    Approve
                  </button>
                  <button
                    className="ghost-button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await rejectCredit(token!, a.id);
                      }, "Declined.")
                    }
                    type="button"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="tab-bar" role="tablist">
        {tabs.map((item) => (
          <button
            aria-selected={tab === item.id}
            className={`tab-button${tab === item.id ? " active" : ""}`}
            key={item.id}
            onClick={() => setTab(item.id)}
            role="tab"
            type="button"
          >
            {item.label}
            {item.badge != null ? <span className="tab-badge">{item.badge}</span> : null}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <>
          {report && canManage ? (
            <div className="branch-totals">
              <span className="branch-totals-eyebrow">All branches · cumulative</span>
              <div className="branch-totals-grid">
                <div>
                  <span>Branches</span>
                  <strong>{report.branches.length}</strong>
                </div>
                <div>
                  <span>Customers</span>
                  <strong>{report.totals.customers}</strong>
                </div>
                <div>
                  <span>Staff</span>
                  <strong>{report.totals.staff}</strong>
                </div>
                <div>
                  <span>Credit outstanding</span>
                  <strong>{naira(report.totals.creditOutstanding)}</strong>
                </div>
                <div>
                  <span>Overdue</span>
                  <strong>{naira(report.totals.creditOverdue)}</strong>
                </div>
              </div>
            </div>
          ) : null}

          {canManage && leaderboard.length > 1 ? (
            <div className="pp-section">
              <h2 className="pp-section-title">Branch leaderboard</h2>
              <div className="branch-board">
                {leaderboard.map((b, i) => (
                  <div className={`branch-board-row${i === 0 ? " lead" : ""}`} key={b.name + i}>
                    <span className="branch-board-rank">{["🥇", "🥈", "🥉"][i] ?? `#${i + 1}`}</span>
                    <span className="branch-board-name">{b.name}</span>
                    {b.overdue > 0 ? <span className="branch-board-flag">{naira(b.overdue)} overdue</span> : null}
                    <strong className="branch-board-volume">{naira(b.volume)}</strong>
                  </div>
                ))}
              </div>
              <p className="branch-board-note">Ranked by business volume (sales + credit issued).</p>
            </div>
          ) : null}

          {!canManage && report ? (
            <div className="branch-report-grid">
              {report.branches.map((branch) => (
                <div className="branch-report-card" key={branch.branchId}>
                  <div className="branch-report-head">
                    <strong>{branch.branchName}</strong>
                    {branch.isPrimary ? <span className="branch-pill">Main</span> : null}
                  </div>
                  <dl className="branch-metric-list">
                    {[...headlineMetrics(branch), ...detailMetrics(branch)].map((row) => (
                      <div className="branch-metric" key={row.label}>
                        <dt>{row.label}</dt>
                        <dd>{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}

      {tab === "branches" ? (
        <div className="pp-section">
          {/* One row per branch showing only the two numbers that matter, with
              the rest a click away. */}
          <div className="branch-accordion">
            {report?.branches.map((branch) => {
              const isOpen = expandedBranch === branch.branchId;
              const settings = branches.find((b) => b.id === branch.branchId);
              return (
                <div className={`branch-accordion-item${isOpen ? " open" : ""}`} key={branch.branchId}>
                  <button
                    aria-expanded={isOpen}
                    className="branch-accordion-head"
                    onClick={() => setExpandedBranch(isOpen ? null : branch.branchId)}
                    type="button"
                  >
                    <span className="branch-accordion-title">
                      <strong>{branch.branchName}</strong>
                      {branch.isPrimary ? <span className="branch-pill">Main</span> : null}
                    </span>
                    <span className="branch-accordion-stats">
                      {headlineMetrics(branch).map((metric) => (
                        <span className={`branch-stat${metric.alert ? " alert" : ""}`} key={metric.label}>
                          <small>{metric.label}</small>
                          <strong>{metric.value}</strong>
                        </span>
                      ))}
                    </span>
                    <span className="branch-accordion-chevron" aria-hidden="true">
                      {isOpen ? "▴" : "▾"}
                    </span>
                  </button>

                  {isOpen ? (
                    <div className="branch-accordion-panel">
                      <dl className="branch-metric-list">
                        {detailMetrics(branch).map((row) => (
                          <div className="branch-metric" key={row.label}>
                            <dt>{row.label}</dt>
                            <dd>{row.value}</dd>
                          </div>
                        ))}
                      </dl>
                      {canManage && settings ? (
                        <div className="branch-limit-row">
                          <label className="field" htmlFor={`limit-${settings.id}`}>
                            <span className="field-label">Staff credit limit per agreement</span>
                            <span className="field-hint">Leave empty for no limit.</span>
                          </label>
                          <div className="branch-limit-controls">
                            <input
                              className="field-input"
                              id={`limit-${settings.id}`}
                              inputMode="numeric"
                              onChange={(e) => setLimitEdits({ ...limitEdits, [settings.id]: e.target.value })}
                              placeholder="No limit"
                              value={limitEdits[settings.id] ?? ""}
                            />
                            <button className="ghost-button" disabled={busy} onClick={() => onSaveLimit(settings)} type="button">
                              Save
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === "staff" && canManage ? (
        <div className="pp-section">
          {newLogin ? (
            <div className="branch-login-callout">
              <strong>New staff login</strong>
              <p>Share these with your staff — this is their login ID, not a personal email.</p>
              <code>{newLogin}</code>
            </div>
          ) : null}
          {staff.length === 0 ? (
            <div className="groups-empty-state">
              <div className="groups-empty-icon">+</div>
              <div>
                <h3 style={{ margin: 0 }}>No staff yet</h3>
                <p style={{ margin: "8px 0 14px", color: "var(--on-surface-variant)" }}>
                  Add someone to run a branch — they get their own login ID.
                </p>
                <button className="pp-pill-button primary" onClick={() => setAddStaffOpen(true)} type="button">
                  Add your first staff
                </button>
              </div>
            </div>
          ) : (
            <div className="branch-staff-list">
              {staff.map((member) => (
                <div className="branch-staff-row" key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <small>
                      {member.loginId}
                      {member.contactPhone ? ` · ${member.contactPhone}` : ""}
                    </small>
                  </div>
                  <div className="branch-staff-meta">
                    <span className="branch-pill">{member.role === "MANAGER" ? "Manager" : "Cashier"}</span>
                    <span>{member.branchName}</span>
                    {member.isActive ? (
                      <button
                        className="ghost-button"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await setBusinessStaffActive(token!, member.id, false);
                          }, `${member.name} deactivated.`)
                        }
                        type="button"
                      >
                        Deactivate
                      </button>
                    ) : (
                      <span className="branch-pill muted">Disabled</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === "activity" ? (
        <div className="pp-section">
          {activity.length === 0 ? (
            <div className="groups-empty-state">
              <div className="groups-empty-icon">◷</div>
              <div>
                <h3 style={{ margin: 0 }}>Nothing yet</h3>
                <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
                  Sales, invoices and credit decisions will show up here as your staff record them.
                </p>
              </div>
            </div>
          ) : (
            <div className="branch-activity">
              {activity.map((event) => (
                <div className="branch-activity-row" key={event.id}>
                  <div className="branch-activity-dot" />
                  <div className="branch-activity-body">
                    <strong>{event.label}</strong>
                    <small>
                      {event.actorName}
                      {event.branchName ? ` · ${event.branchName}` : ""} · {new Date(event.createdAt).toLocaleString()}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {addBranchOpen ? (
        <div className="modal-backdrop" onClick={() => setAddBranchOpen(false)} role="presentation">
          <div
            aria-label="Add a branch"
            aria-modal="true"
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="modal-head">
              <div>
                <span className="modal-eyebrow">New branch</span>
                <h2>Add a branch</h2>
              </div>
              <button aria-label="Close" className="modal-close" onClick={() => setAddBranchOpen(false)} type="button">
                ✕
              </button>
            </div>
            <form className="modal-form" onSubmit={onCreateBranch}>
              <label className="field">
                <span className="field-label">Branch name</span>
                <input
                  autoFocus
                  className="field-input"
                  onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
                  placeholder="e.g. Surulere"
                  value={branchForm.name}
                />
              </label>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">
                    Code <span className="field-optional">optional</span>
                  </span>
                  <input
                    className="field-input"
                    onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                    placeholder="SUR"
                    value={branchForm.code}
                  />
                </label>
                <label className="field">
                  <span className="field-label">
                    Credit limit (₦) <span className="field-optional">optional</span>
                  </span>
                  <input
                    className="field-input"
                    inputMode="numeric"
                    onChange={(e) => setBranchForm({ ...branchForm, creditLimit: e.target.value })}
                    placeholder="No limit"
                    value={branchForm.creditLimit}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button className="ghost-button" disabled={busy} onClick={() => setAddBranchOpen(false)} type="button">
                  Cancel
                </button>
                <button className="pp-pill-button primary" disabled={busy} type="submit">
                  Add branch
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {addStaffOpen ? (
        <div className="modal-backdrop" onClick={() => setAddStaffOpen(false)} role="presentation">
          <div
            aria-label="Add staff"
            aria-modal="true"
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="modal-head">
              <div>
                <span className="modal-eyebrow">New staff login</span>
                <h2>Add staff</h2>
              </div>
              <button aria-label="Close" className="modal-close" onClick={() => setAddStaffOpen(false)} type="button">
                ✕
              </button>
            </div>
            <form className="modal-form" onSubmit={onCreateStaff}>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">First name</span>
                  <input
                    autoFocus
                    className="field-input"
                    onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })}
                    value={staffForm.firstName}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Last name</span>
                  <input
                    className="field-input"
                    onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })}
                    value={staffForm.lastName}
                  />
                </label>
              </div>
              <label className="field">
                <span className="field-label">Branch</span>
                <select
                  className="field-input"
                  onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })}
                  value={staffForm.branchId}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Role</span>
                <select
                  className="field-input"
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as "MANAGER" | "CASHIER" })}
                  value={staffForm.role}
                >
                  <option value="CASHIER">Cashier — record sales &amp; invoices</option>
                  <option value="MANAGER">Manager — full branch control</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Temporary password</span>
                <input
                  className="field-input"
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="8+ characters"
                  type="password"
                  value={staffForm.password}
                />
                <span className="field-hint">They'll use this with the login ID Assist generates.</span>
              </label>
              <label className="field">
                <span className="field-label">
                  Contact phone <span className="field-optional">optional</span>
                </span>
                <input
                  className="field-input"
                  inputMode="tel"
                  onChange={(e) => setStaffForm({ ...staffForm, contactPhone: e.target.value })}
                  value={staffForm.contactPhone}
                />
              </label>
              <div className="modal-actions">
                <button className="ghost-button" disabled={busy} onClick={() => setAddStaffOpen(false)} type="button">
                  Cancel
                </button>
                <button className="pp-pill-button primary" disabled={busy} type="submit">
                  Create staff login
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
