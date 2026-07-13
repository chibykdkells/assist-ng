"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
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

const metricRows = (b: Omit<BranchReport, "branchId" | "branchName" | "isPrimary">) => [
  { label: "Customers", value: String(b.customers) },
  { label: "Staff", value: String(b.staff) },
  { label: "Sales issued", value: naira(b.salesTotal) },
  { label: "Invoices outstanding", value: naira(b.invoicesOutstanding) },
  { label: "Credit issued", value: `${b.creditIssuedCount} · ${naira(b.creditIssuedAmount)}` },
  { label: "Credit outstanding", value: naira(b.creditOutstanding) },
  { label: "Overdue", value: naira(b.creditOverdue) }
];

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

  const [branchForm, setBranchForm] = useState({ name: "", code: "", creditLimit: "" });
  const [limitEdits, setLimitEdits] = useState<Record<string, string>>({});
  const [staffForm, setStaffForm] = useState({ firstName: "", lastName: "", contactPhone: "", password: "", branchId: "", role: "CASHIER" as "MANAGER" | "CASHIER" });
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
    }, "Staff login created — share the login ID and password below.");
  }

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

  return (
    <AppShell title="Branches" subtitle={canManage ? "Every branch's performance, and your staff." : "Your branch at a glance."}>
      {error ? <p className="form-error">{error}</p> : null}
      {notice ? <p className="form-success">{notice}</p> : null}

      {report && canManage ? (
        <div className="branch-totals">
          <span className="branch-totals-eyebrow">All branches · cumulative</span>
          <div className="branch-totals-grid">
            <div><span>Branches</span><strong>{report.branches.length}</strong></div>
            <div><span>Customers</span><strong>{report.totals.customers}</strong></div>
            <div><span>Staff</span><strong>{report.totals.staff}</strong></div>
            <div><span>Credit outstanding</span><strong>{naira(report.totals.creditOutstanding)}</strong></div>
            <div><span>Overdue</span><strong>{naira(report.totals.creditOverdue)}</strong></div>
          </div>
        </div>
      ) : null}

      {canManage && report && report.branches.length > 1 ? (
        <div className="pp-section">
          <h2 className="pp-section-title">Branch leaderboard</h2>
          <div className="branch-board">
            {[...report.branches]
              .map((b) => ({ name: b.branchName, volume: b.salesTotal + b.creditIssuedAmount, overdue: b.creditOverdue }))
              .sort((a, b) => b.volume - a.volume)
              .map((b, i) => (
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

      {canManage && approvals.length > 0 ? (
        <div className="pp-section">
          <h2 className="pp-section-title">Awaiting your approval</h2>
          <div className="branch-staff-list">
            {approvals.map((a) => (
              <div className="branch-staff-row" key={a.id}>
                <div>
                  <strong>{naira(a.creditAmount)} · {a.buyerName}</strong>
                  <small>{a.goodsDescription} · due {new Date(a.dueAt).toLocaleDateString()}</small>
                </div>
                <div className="branch-staff-meta">
                  <button className="pp-pill-button primary" disabled={busy} onClick={() => run(async () => { await approveCredit(token!, a.id); }, "Approved — the buyer has been notified.")} type="button">Approve</button>
                  <button className="ghost-button" disabled={busy} onClick={() => run(async () => { await rejectCredit(token!, a.id); }, "Declined.")} type="button">Decline</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="pp-section">
        <h2 className="pp-section-title">{canManage ? "Per branch" : "Your branch"}</h2>
        <div className="branch-report-grid">
          {report?.branches.map((branch) => (
            <div className="branch-report-card" key={branch.branchId}>
              <div className="branch-report-head">
                <strong>{branch.branchName}</strong>
                {branch.isPrimary ? <span className="branch-pill">Main</span> : null}
              </div>
              <dl className="branch-metric-list">
                {metricRows(branch).map((row) => (
                  <div className="branch-metric" key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </div>

      {canManage ? (
        <>
          <div className="pp-section">
            <h2 className="pp-section-title">Branch settings</h2>
            <div className="branch-staff-list">
              {branches.map((branch) => (
                <div className="branch-staff-row" key={branch.id}>
                  <div>
                    <strong>{branch.name}{branch.isPrimary ? " · Main" : ""}</strong>
                    <small>Staff credit limit per agreement</small>
                  </div>
                  <div className="branch-staff-meta">
                    <input
                      className="field-input"
                      style={{ maxWidth: 150 }}
                      inputMode="numeric"
                      placeholder="No limit"
                      value={limitEdits[branch.id] ?? ""}
                      onChange={(e) => setLimitEdits({ ...limitEdits, [branch.id]: e.target.value })}
                    />
                    <button className="ghost-button" disabled={busy} onClick={() => onSaveLimit(branch)} type="button">Save</button>
                  </div>
                </div>
              ))}
            </div>

            <form className="branch-form" onSubmit={onCreateBranch} style={{ marginTop: 16 }}>
              <input className="field-input" placeholder="New branch name (e.g. Surulere)" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
              <input className="field-input" placeholder="Code (optional)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} />
              <input className="field-input" inputMode="numeric" placeholder="Credit limit (₦, optional)" value={branchForm.creditLimit} onChange={(e) => setBranchForm({ ...branchForm, creditLimit: e.target.value })} />
              <button className="pp-pill-button primary" type="submit" disabled={busy}>Add branch</button>
            </form>
          </div>

          <div className="pp-section">
            <h2 className="pp-section-title">Staff</h2>
            {newLogin ? (
              <div className="branch-login-callout">
                <strong>New staff login</strong>
                <p>Share these with your staff — this is their login ID, not a personal email.</p>
                <code>{newLogin}</code>
              </div>
            ) : null}
            <div className="branch-staff-list">
              {staff.length === 0 ? (
                <p style={{ color: "var(--on-surface-variant)" }}>No staff yet. Add someone below to run a branch.</p>
              ) : (
                staff.map((member) => (
                  <div className="branch-staff-row" key={member.id}>
                    <div>
                      <strong>{member.name}</strong>
                      <small>{member.loginId}{member.contactPhone ? ` · ${member.contactPhone}` : ""}</small>
                    </div>
                    <div className="branch-staff-meta">
                      <span className="branch-pill">{member.role === "MANAGER" ? "Manager" : "Cashier"}</span>
                      <span>{member.branchName}</span>
                      {member.isActive ? (
                        <button className="ghost-button" disabled={busy} onClick={() => run(async () => { await setBusinessStaffActive(token!, member.id, false); }, `${member.name} deactivated.`)} type="button">Deactivate</button>
                      ) : (
                        <span className="branch-pill muted">Disabled</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form className="branch-form" onSubmit={onCreateStaff} style={{ marginTop: 16 }}>
              <input className="field-input" placeholder="First name" value={staffForm.firstName} onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })} />
              <input className="field-input" placeholder="Last name" value={staffForm.lastName} onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })} />
              <input className="field-input" placeholder="Contact phone (optional)" value={staffForm.contactPhone} onChange={(e) => setStaffForm({ ...staffForm, contactPhone: e.target.value })} />
              <input className="field-input" type="password" placeholder="Temporary password (8+ chars)" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} />
              <select className="field-input" value={staffForm.branchId} onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select className="field-input" value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as "MANAGER" | "CASHIER" })}>
                <option value="CASHIER">Cashier — record sales & invoices</option>
                <option value="MANAGER">Manager — full branch control</option>
              </select>
              <button className="pp-pill-button primary" type="submit" disabled={busy}>Create staff login</button>
            </form>
          </div>
        </>
      ) : null}

      {activity.length > 0 ? (
        <div className="pp-section">
          <h2 className="pp-section-title">Recent activity</h2>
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
        </div>
      ) : null}
    </AppShell>
  );
}
