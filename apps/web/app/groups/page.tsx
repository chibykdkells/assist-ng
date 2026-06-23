"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { GroupsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { listGroups } from "../lib/api";
import { useSession } from "../lib/session";

type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

function readStoredAccountType(): AccountType {
  if (typeof window === "undefined") return "INDIVIDUAL";
  const raw = window.localStorage.getItem("assist.signup.accountType");
  if (raw === "BUSINESS" || raw === "COOPERATIVE" || raw === "INDIVIDUAL") return raw;
  return "INDIVIDUAL";
}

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

export default function GroupsPage() {
  const { session } = useSession();
  const [groups, setGroups] = useState<GroupsListResponse>({ groups: [] });
  const [error, setError] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<AccountType>("INDIVIDUAL");

  useEffect(() => {
    setAccountType(readStoredAccountType());
  }, []);

  useEffect(() => {
    if (!session) return;
    if (accountType === "BUSINESS") return;
    listGroups(session.tokens.accessToken)
      .then(setGroups)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load groups."));
  }, [session, accountType]);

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

  const joinAction = (
    <Link className="pp-pill-button primary" href="/groups?action=join" style={{ textDecoration: "none" }}>
      + Join a group
    </Link>
  );

  return (
    <AppShell title="Groups" subtitle="Save together with the people you trust." actions={joinAction}>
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
                Ask a group admin for a join link, or start your own below.
              </p>
              <Link className="pp-pill-button primary" href="/groups?action=join" style={{ textDecoration: "none" }}>
                Find a group to join
              </Link>
            </div>
          </div>
        ) : (
          <div className="groups-card-grid">
            {groups.groups.map((group) => {
              const fillPct = Math.min(100, Math.round((group.memberCount / group.memberCap) * 100));
              return (
                <Link className="groups-card" href={`/groups/${group.id}`} key={group.id}>
                  <div className="groups-card-stripe" style={{ background: statusTone(group.status) }} />
                  <div className="groups-card-body">
                    <div className="groups-card-status-row">
                      <span className="groups-card-status" style={{ color: statusTone(group.status) }}>
                        {group.status}
                      </span>
                      <span className="groups-card-frequency">{group.contributionFrequency}</span>
                    </div>
                    <h3 className="groups-card-name">{group.name}</h3>
                    <div className="groups-card-amount">
                      <span className="groups-card-amount-eyebrow">Contribution</span>
                      <strong>₦{Number(group.contributionAmount).toLocaleString()}</strong>
                      <small>per cycle</small>
                    </div>
                    <div className="groups-card-members">
                      <div className="groups-card-members-row">
                        <span>Members</span>
                        <span>{group.memberCount} / {group.memberCap}</span>
                      </div>
                      <div className="groups-card-track">
                        <div className="groups-card-fill" style={{ width: `${fillPct}%` }} />
                      </div>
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
              Set the contribution amount, the cycle frequency, and how many members can join. ASSIST handles the
              schedule, reminders, and payouts so you can focus on the people, not the spreadsheet.
            </p>
            <Link className="pp-pill-button primary" href="/groups?action=create" style={{ textDecoration: "none" }}>
              Create a group
            </Link>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
