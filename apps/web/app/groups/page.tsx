"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { ContributionFrequency, GroupsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { accountTypeFromRole } from "../lib/account-type";
import { createGroup, listGroups } from "../lib/api";
import { useSession } from "../lib/session";

function statusTone(status: string) {
  switch (status) {
    case "ACTIVE":
      return "var(--primary)";
    case "PENDING":
    case "SETUP":
      return "var(--tertiary, #9a6400)";
    case "COMPLETED":
      return "var(--on-surface-variant)";
    default:
      return "var(--on-surface-variant)";
  }
}

type CreateForm = {
  name: string;
  contributionAmount: string;
  contributionFrequency: ContributionFrequency;
  memberCap: string;
  adminFeeEnabled: boolean;
  adminFeeAmount: string;
};

const emptyForm: CreateForm = {
  name: "",
  contributionAmount: "",
  contributionFrequency: "MONTHLY",
  memberCap: "",
  adminFeeEnabled: false,
  adminFeeAmount: ""
};

export default function GroupsPage() {
  const { session } = useSession();
  const [groups, setGroups] = useState<GroupsListResponse>({ groups: [] });
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateForm>(emptyForm);
  const [showOptions, setShowOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const accountType = accountTypeFromRole(session?.user.role);

  const reload = useCallback(() => {
    if (!session) return;
    listGroups(session.tokens.accessToken)
      .then(setGroups)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load groups."));
  }, [session]);

  useEffect(() => {
    if (!session) return;
    if (accountType === "BUSINESS") return;
    reload();
  }, [session, accountType, reload]);

  // Honour the ?action=create deep link (used by the CTAs elsewhere).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const action = new URLSearchParams(window.location.search).get("action");
    if (action === "create") setCreateOpen(true);
  }, []);

  // Lock body scroll while the modal is open and close on Escape.
  useEffect(() => {
    if (!createOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCreateOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [createOpen]);

  function openCreate() {
    setForm(emptyForm);
    setShowOptions(false);
    setCreateError(null);
    setCreateOpen(true);
  }

  async function onSubmitCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) return;

    const contributionAmount = Number(form.contributionAmount);
    const trimmedCap = form.memberCap.trim();
    const memberCap = trimmedCap === "" ? undefined : Number(trimmedCap);
    const adminFeeAmount = form.adminFeeEnabled ? Number(form.adminFeeAmount || 0) : 0;

    if (form.name.trim().length < 3) {
      setCreateError("Group name must be at least 3 characters.");
      return;
    }
    if (!Number.isFinite(contributionAmount) || contributionAmount < 100) {
      setCreateError("Enter a contribution amount of at least ₦100.");
      return;
    }
    if (memberCap !== undefined && (!Number.isInteger(memberCap) || memberCap < 2 || memberCap > 200)) {
      setCreateError("Member count must be a whole number between 2 and 200, or left empty.");
      return;
    }
    if (form.adminFeeEnabled && (!Number.isFinite(adminFeeAmount) || adminFeeAmount < 0)) {
      setCreateError("Enter a valid admin fee amount.");
      return;
    }

    setSubmitting(true);
    setCreateError(null);
    try {
      await createGroup(session.tokens.accessToken, {
        name: form.name.trim(),
        description: "",
        contributionAmount,
        contributionFrequency: form.contributionFrequency,
        ...(memberCap !== undefined ? { memberCap } : {}),
        visibility: "PRIVATE",
        collectionMethod: "WALLET",
        adminFeeEnabled: form.adminFeeEnabled,
        adminFeeAmount,
        trustTier: "STANDARD",
        enforcementMode: "STANDARD",
        payoutMethod: "ROTATIONAL",
        payoutOrderMethod: "FIXED_ORDER"
      });
      setCreateOpen(false);
      reload();
    } catch (caught) {
      setCreateError(caught instanceof Error ? caught.message : "Unable to create group.");
    } finally {
      setSubmitting(false);
    }
  }

  if (accountType === "BUSINESS") {
    return (
      <AppShell title="Groups" subtitle="">
        <div className="groups-empty-state">
          <div className="groups-empty-icon">◉</div>
          <div>
            <h3 style={{ margin: 0 }}>Groups are for individual accounts</h3>
            <p style={{ margin: "8px 0 0", color: "var(--on-surface-variant)" }}>
              Business accounts work through{" "}
              <Link href="/trade-credit" style={{ color: "var(--primary)", fontWeight: 700 }}>Trade Credit</Link>
              {" and "}
              <Link href="/agreements" style={{ color: "var(--primary)", fontWeight: 700 }}>Trade Agreements</Link>.
            </p>
          </div>
        </div>
      </AppShell>
    );
  }

  const createAction = (
    <button className="pp-pill-button primary" onClick={openCreate} type="button">
      + Create a group
    </button>
  );

  return (
    <AppShell title="Groups" subtitle="Save together with the people you trust." actions={createAction}>
      <div className="groups-intro-banner">
        <div className="groups-intro-icon">◉</div>
        <div>
          <h2>Group savings, the way Nigerians actually save.</h2>
          <p>
            Family, friends, church members, market traders — pool money together for rotating contribution cycles
            (esusu), occasions like weddings or back-to-school, or any agreed shared purpose. Every contribution and
            payout is tracked, so trust is verified, not assumed.
          </p>
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="pp-section">
        <div className="groups-section-head">
          <h2 className="pp-section-title" style={{ marginBottom: 0 }}>Groups you belong to</h2>
          <span className="groups-count-pill">{groups.groups.length}</span>
        </div>

        {groups.groups.length === 0 ? (
          <div className="groups-empty-state">
            <div className="groups-empty-icon">+</div>
            <div>
              <h3 style={{ margin: 0 }}>You haven't joined any groups yet</h3>
              <p style={{ margin: "8px 0 14px", color: "var(--on-surface-variant)" }}>
                Start your own contribution group and invite the people you trust.
              </p>
              <button className="pp-pill-button primary" onClick={openCreate} type="button">
                Create your first group
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "1px",
              backgroundColor: "var(--outline-variant)",
              borderRadius: "8px",
              overflow: "hidden",
            }}
          >
            {groups.groups.map((group) => {
              const capLabel = group.memberCap == null ? "Open" : group.memberCap;
              return (
                <Link
                  href={`/groups/${group.id}`}
                  key={group.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "12px 16px",
                    backgroundColor: "var(--surface)",
                    textDecoration: "none",
                    color: "inherit",
                    transition: "background-color 0.2s",
                  }}
                >
                  <div
                    style={{
                      width: "40px",
                      height: "40px",
                      borderRadius: "8px",
                      background: statusTone(group.status),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "20px",
                      flexShrink: 0,
                    }}
                  >
                    👥
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: "14px", fontWeight: 500, lineHeight: 1.4 }}>{group.name}</div>
                    <div
                      style={{
                        fontSize: "12px",
                        color: "var(--on-surface-variant)",
                        lineHeight: 1.4,
                      }}
                    >
                      {group.status} • {group.contributionFrequency}
                    </div>
                  </div>
                  <div
                    style={{
                      textAlign: "right",
                      fontSize: "13px",
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ fontWeight: 600 }}>₦{Number(group.contributionAmount).toLocaleString()}</div>
                    <div style={{ color: "var(--on-surface-variant)", fontSize: "11px" }}>
                      {group.memberCount}/{capLabel}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">Start your own</h2>
        <div className="groups-create-card">
          <div className="groups-create-card-deco" aria-hidden="true">◉</div>
          <div className="groups-create-card-body">
            <span className="groups-create-card-eyebrow">For your circle</span>
            <h3>Start a contribution group</h3>
            <p>
              Set the contribution amount, the cycle frequency, and how many members can join. Assist handles the
              schedule, reminders, and payouts so you can focus on the people, not the spreadsheet.
            </p>
            <button className="pp-pill-button primary" onClick={openCreate} type="button">
              Create a group
            </button>
          </div>
        </div>
      </div>

      {createOpen ? (
        <div
          className="modal-backdrop"
          onClick={() => setCreateOpen(false)}
          role="presentation"
        >
          <div
            className="modal-card"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Create a contribution group"
          >
            <div className="modal-head">
              <div>
                <span className="modal-eyebrow">New group</span>
                <h2>Create a contribution group</h2>
              </div>
              <button className="modal-close" onClick={() => setCreateOpen(false)} aria-label="Close" type="button">
                ✕
              </button>
            </div>

            <form className="modal-form" onSubmit={onSubmitCreate}>
              <label className="field">
                <span className="field-label">Group name</span>
                <input
                  className="field-input"
                  value={form.name}
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="e.g. Market Traders Esusu"
                  autoFocus
                />
              </label>

              <div className="field-row">
                <label className="field">
                  <span className="field-label">Contribution (₦)</span>
                  <input
                    className="field-input"
                    inputMode="numeric"
                    value={form.contributionAmount}
                    onChange={(event) => setForm((prev) => ({ ...prev, contributionAmount: event.target.value }))}
                    placeholder="50000"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Frequency</span>
                  <select
                    className="field-input"
                    value={form.contributionFrequency}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, contributionFrequency: event.target.value as ContributionFrequency }))
                    }
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </label>
              </div>

              {/* Name, amount and frequency are all a group actually needs.
                  Member cap and admin fee are real but rarer decisions, so they
                  fold away rather than padding the form everyone sees. */}
              <button
                aria-expanded={showOptions}
                className="disclosure-toggle"
                onClick={() => setShowOptions((prev) => !prev)}
                type="button"
              >
                <span>Member limit &amp; admin fee</span>
                <span aria-hidden="true">{showOptions ? "▴" : "▾"}</span>
              </button>

              {showOptions ? (
                <div className="disclosure-panel">
                  <label className="field">
                    <span className="field-label">
                      Number of members <span className="field-optional">optional</span>
                    </span>
                    <input
                      className="field-input"
                      inputMode="numeric"
                      value={form.memberCap}
                      onChange={(event) => setForm((prev) => ({ ...prev, memberCap: event.target.value }))}
                      placeholder="Leave empty to keep inviting"
                    />
                    <span className="field-hint">
                      Leave empty if you're not sure yet — you can keep inviting members until the group is started.
                      Once contributions begin, membership locks until the cycle completes.
                    </span>
                  </label>

                  <div className="toggle-field">
                    <div className="toggle-field-copy">
                      <span className="field-label">Charge an admin fee</span>
                      <span className="field-hint">A small fee to the admin, applied once per full round.</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.adminFeeEnabled}
                      aria-label="Charge an admin fee"
                      className={`toggle-switch${form.adminFeeEnabled ? " on" : ""}`}
                      onClick={() => setForm((prev) => ({ ...prev, adminFeeEnabled: !prev.adminFeeEnabled }))}
                    >
                      <span className="toggle-knob" />
                    </button>
                  </div>

                  {form.adminFeeEnabled ? (
                    <label className="field">
                      <span className="field-label">Admin fee (₦)</span>
                      <input
                        className="field-input"
                        inputMode="numeric"
                        value={form.adminFeeAmount}
                        onChange={(event) => setForm((prev) => ({ ...prev, adminFeeAmount: event.target.value }))}
                        placeholder="1000"
                      />
                    </label>
                  ) : null}
                </div>
              ) : null}

              {createError ? <p className="form-error" style={{ margin: 0 }}>{createError}</p> : null}

              <div className="modal-actions">
                <button className="ghost-button" onClick={() => setCreateOpen(false)} type="button" disabled={submitting}>
                  Cancel
                </button>
                <button className="pp-pill-button primary" type="submit" disabled={submitting}>
                  {submitting ? "Creating…" : "Create group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}
