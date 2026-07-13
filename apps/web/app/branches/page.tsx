"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import {
  createBranch,
  createBusinessStaff,
  getBusinessReport,
  listBranches,
  listBusinessStaff,
  type BranchReport,
  type BusinessBranch,
  type BusinessReport,
  type BusinessStaffMember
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
  const [error, setError] = useState<string | null>(null);

  const [branchForm, setBranchForm] = useState({ name: "", code: "", address: "" });
  const [staffForm, setStaffForm] = useState({ firstName: "", lastName: "", email: "", phone: "", password: "", branchId: "", role: "CASHIER" as "MANAGER" | "CASHIER" });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!session) return;
    const token = session.tokens.accessToken;
    try {
      const [rep, br] = await Promise.all([getBusinessReport(token), listBranches(token)]);
      setReport(rep);
      setBranches(br.branches);
      setCanManage(br.canManage);
      if (br.canManage) {
        const st = await listBusinessStaff(token);
        setStaff(st.staff);
        setStaffForm((prev) => ({ ...prev, branchId: prev.branchId || br.branches[0]?.id || "" }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load branch data.");
    }
  }, [session]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function onCreateBranch(event: FormEvent) {
    event.preventDefault();
    if (!session || branchForm.name.trim().length < 2) return;
    setBusy(true);
    setNotice(null);
    try {
      await createBranch(session.tokens.accessToken, {
        name: branchForm.name.trim(),
        code: branchForm.code.trim() || undefined,
        address: branchForm.address.trim() || undefined
      });
      setBranchForm({ name: "", code: "", address: "" });
      setNotice("Branch added.");
      await reload();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not add branch.");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateStaff(event: FormEvent) {
    event.preventDefault();
    if (!session) return;
    if (!staffForm.branchId || staffForm.password.length < 8) {
      setNotice("Pick a branch and set a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await createBusinessStaff(session.tokens.accessToken, {
        firstName: staffForm.firstName.trim(),
        lastName: staffForm.lastName.trim(),
        email: staffForm.email.trim(),
        phone: staffForm.phone.trim(),
        password: staffForm.password,
        branchId: staffForm.branchId,
        role: staffForm.role
      });
      setStaffForm((prev) => ({ ...prev, firstName: "", lastName: "", email: "", phone: "", password: "" }));
      setNotice("Staff account created. Share the login with them.");
      await reload();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Could not create staff.");
    } finally {
      setBusy(false);
    }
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
    <AppShell
      title="Branches"
      subtitle={canManage ? "Every branch's performance, and your staff." : "Your branch at a glance."}
    >
      {error ? <p className="form-error">{error}</p> : null}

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
          {notice ? <p className="form-success">{notice}</p> : null}

          <div className="pp-section">
            <h2 className="pp-section-title">Add a branch</h2>
            <form className="branch-form" onSubmit={onCreateBranch}>
              <input className="field-input" placeholder="Branch name (e.g. Surulere)" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} />
              <input className="field-input" placeholder="Code (optional)" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} />
              <input className="field-input" placeholder="Address (optional)" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} />
              <button className="pp-pill-button primary" type="submit" disabled={busy}>Add branch</button>
            </form>
          </div>

          <div className="pp-section">
            <h2 className="pp-section-title">Staff</h2>
            <div className="branch-staff-list">
              {staff.length === 0 ? (
                <p style={{ color: "var(--on-surface-variant)" }}>No staff yet. Add someone below to run a branch.</p>
              ) : (
                staff.map((member) => (
                  <div className="branch-staff-row" key={member.id}>
                    <div>
                      <strong>{member.name}</strong>
                      <small>{member.email} · {member.phone}</small>
                    </div>
                    <div className="branch-staff-meta">
                      <span className="branch-pill">{member.role === "MANAGER" ? "Manager" : "Cashier"}</span>
                      <span>{member.branchName}</span>
                      {!member.isActive ? <span className="branch-pill muted">Disabled</span> : null}
                    </div>
                  </div>
                ))
              )}
            </div>

            <form className="branch-form" onSubmit={onCreateStaff} style={{ marginTop: 16 }}>
              <input className="field-input" placeholder="First name" value={staffForm.firstName} onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })} />
              <input className="field-input" placeholder="Last name" value={staffForm.lastName} onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })} />
              <input className="field-input" placeholder="Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
              <input className="field-input" placeholder="Phone (0803…)" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} />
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
    </AppShell>
  );
}
