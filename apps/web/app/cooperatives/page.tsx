"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { CooperativesListResponse, CooperativeMyInvitationsListResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { listCooperatives, listMyCooperativeInvitations, respondToCooperativeInvitation } from "../lib/api";
import { useSession } from "../lib/session";

type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

function readStoredAccountType(): AccountType {
  if (typeof window === "undefined") return "INDIVIDUAL";
  const raw = window.localStorage.getItem("assist.signup.accountType");
  if (raw === "BUSINESS" || raw === "COOPERATIVE" || raw === "INDIVIDUAL") return raw;
  return "INDIVIDUAL";
}

export default function CooperativesPage() {
  const { session } = useSession();
  const [coops, setCoops] = useState<CooperativesListResponse>({ cooperatives: [] });
  const [invitations, setInvitations] = useState<CooperativeMyInvitationsListResponse>({ invitations: [] });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<AccountType>("INDIVIDUAL");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterScope, setFilterScope] = useState<"all" | "public" | "jurisdiction">("all");

  useEffect(() => {
    setAccountType(readStoredAccountType());
  }, []);

  async function reload() {
    if (!session) return;
    const token = session.tokens.accessToken;
    const [list, invs] = await Promise.all([listCooperatives(token), listMyCooperativeInvitations(token)]);
    setCoops(list);
    setInvitations(invs);
  }

  useEffect(() => {
    if (!session || accountType === "BUSINESS") return;
    reload().catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, accountType]);

  async function respond(invitationId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) return;
    setBusy(invitationId);
    try {
      await respondToCooperativeInvitation(session.tokens.accessToken, invitationId, status);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to respond.");
    } finally {
      setBusy(null);
    }
  }

  if (accountType === "BUSINESS") {
    return (
      <AppShell title="Cooperatives" subtitle="">
        <div className="pp-empty">
          Cooperatives are for individual and cooperative accounts. Business accounts work through{" "}
          <Link href="/trade-credit" style={{ color: "var(--primary)", fontWeight: 700 }}>Trade Credit</Link>.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Cooperatives" subtitle="Find one to join, or manage the ones you already belong to.">
      {error ? <p className="form-error">{error}</p> : null}

      <p style={{ maxWidth: 720, color: "var(--on-surface-variant)", marginTop: 0 }}>
        Cooperatives are registered societies for community-based lending and shared savings. To start a new cooperative,
        register it during sign-up — once verified, members can join it from here.
      </p>

      <div className="pp-section">
        <h2 className="pp-section-title">Find a cooperative</h2>
        <div className="coop-discovery">
          <div className="coop-discovery-search">
            <span className="coop-discovery-search-icon">⌕</span>
            <input
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search by cooperative name…"
              value={searchQuery}
            />
          </div>
          <div className="lending-filter-pills" style={{ marginTop: 14 }}>
            {(["all", "public", "jurisdiction"] as const).map((scope) => (
              <button
                className={`lending-filter-pill${filterScope === scope ? " active" : ""}`}
                key={scope}
                onClick={() => setFilterScope(scope)}
                type="button"
              >
                {scope === "all" ? "All" : scope === "public" ? "Open to public" : "In my jurisdiction"}
              </button>
            ))}
          </div>
          <p className="coop-discovery-hint">
            Discovery results will appear here once the search service is connected.
          </p>
        </div>
      </div>

      {invitations.invitations.length > 0 ? (
        <div className="pp-section">
          <h2 className="pp-section-title">Pending invitations</h2>
          <div className="pp-list">
            {invitations.invitations.map((inv) => (
              <div className="pp-list-row" key={inv.id}>
                <div className="pp-list-icon">📩</div>
                <div className="pp-list-body">
                  <strong>{inv.cooperativeName}</strong>
                  {inv.message ? <small>"{inv.message}"</small> : null}
                </div>
                <button
                  className="pp-pill-button primary"
                  disabled={busy === inv.id}
                  onClick={() => respond(inv.id, "ACCEPTED")}
                  style={{ minHeight: 36, padding: "0 16px", fontSize: 13 }}
                  type="button"
                >
                  Accept
                </button>
                <button
                  className="pp-pill-button ghost"
                  disabled={busy === inv.id}
                  onClick={() => respond(inv.id, "DECLINED")}
                  style={{ minHeight: 36, padding: "0 16px", fontSize: 13 }}
                  type="button"
                >
                  Decline
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="pp-section">
        <h2 className="pp-section-title">Your cooperatives</h2>
        {coops.cooperatives.length === 0 ? (
          <div className="pp-empty">You're not in any cooperatives yet.</div>
        ) : (
          <div className="pp-grid">
            {coops.cooperatives.map((coop) => (
              <div className="pp-card" key={coop.id}>
                <p style={{ margin: 0, color: "var(--on-surface-variant)", fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
                  {coop.verificationStatus}
                </p>
                <h3 style={{ margin: "8px 0 4px" }}>{coop.name}</h3>
                <p style={{ margin: 0, color: "var(--on-surface-variant)", fontSize: 13 }}>
                  {coop.memberCount} member{coop.memberCount === 1 ? "" : "s"} · Reg. {coop.registrationNumber}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
