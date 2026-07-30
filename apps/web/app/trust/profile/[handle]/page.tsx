"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicTrustProfile } from "@assist/shared";
import { AppShell } from "../../../components/app-shell";
import { getPublicTrustProfile } from "../../../lib/api";
import { useSession } from "../../../lib/session";

const trustTierEmoji: Record<string, string> = {
  NEW: "🌱",
  GROWING: "🌿",
  ESTABLISHED: "🤝",
  TRUSTED: "⭐",
  PREMIER: "👑"
};

const commitmentColor: Record<string, string> = {
  MINIMAL: "#2f9e6f",
  LOW: "#2f9e6f",
  MODERATE: "#2f6fd0",
  HIGH: "#c07d1a",
  VERY_HIGH: "#b0402a"
};

const trustTierColor: Record<string, string> = {
  NEW: "#4f8aff",
  GROWING: "#0070e0",
  ESTABLISHED: "#003087",
  TRUSTED: "#0055c8",
  PREMIER: "#d97757"
};

export default function PublicTrustProfilePage() {
  const params = useParams<{ handle: string }>();
  const { session, status } = useSession();
  const [profile, setProfile] = useState<PublicTrustProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params?.handle) return;
    getPublicTrustProfile(session?.tokens.accessToken, params.handle)
      .then((data) => setProfile(data.profile))
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load profile."));
  }, [params?.handle, session]);

  if (status === "loading") {
    return (
      <main className="shell">
        <div style={{ padding: 48, textAlign: "center", color: "var(--on-surface-variant)" }}>Loading…</div>
      </main>
    );
  }

  const getTierScore = (tier: string) => {
    const scores: Record<string, number> = { NEW: 36, GROWING: 52, ESTABLISHED: 68, TRUSTED: 84, PREMIER: 100 };
    return scores[tier] || 36;
  };

  function handleGoBack() {
    if (typeof window !== "undefined") {
      window.history.back();
    }
  }

  const content = (
    <div style={{ maxWidth: "700px", margin: "0 auto" }}>
      {error ? <p className="form-error" style={{ marginBottom: "24px" }}>{error}</p> : null}
      {!profile ? (
        <div style={{ padding: "48px", textAlign: "center", color: "var(--on-surface-variant)" }}>Loading…</div>
      ) : (
        <>
          {/* Back Button */}
          <div style={{ marginBottom: "16px" }}>
            <button
              onClick={handleGoBack}
              style={{
                background: "transparent",
                color: "var(--primary)",
                border: "none",
                padding: "8px 0",
                fontSize: "14px",
                fontWeight: "600",
                cursor: "pointer"
              }}
            >
              ← Back
            </button>
          </div>

          {/* Person Card */}
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: "30px",
              marginBottom: "24px",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
              textAlign: "center"
            }}
          >
            <div
              style={{
                width: "80px",
                height: "80px",
                background: "linear-gradient(135deg, #0070e0, #003087)",
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "32px",
                fontWeight: "bold",
                color: "white",
                margin: "0 auto 20px"
              }}
            >
              {profile.initials}
            </div>
            <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--on-surface)", marginBottom: "8px" }}>
              {profile.displayName}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "16px",
                flexWrap: "wrap",
                fontSize: "13px",
                color: "var(--on-surface-variant)"
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  background: "var(--surface-container)",
                  padding: "6px 12px",
                  borderRadius: "8px"
                }}
              >
                👤 {profile.kind === "BUSINESS" ? "Business" : "Individual"}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  background: "var(--surface-container)",
                  padding: "6px 12px",
                  borderRadius: "8px"
                }}
              >
                🆔 {profile.assistId}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  background: "var(--surface-container)",
                  padding: "6px 12px",
                  borderRadius: "8px"
                }}
              >
                📅 Joined {new Date(profile.memberSince).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
              </div>
            </div>
          </div>

          {/* Trust Score Card */}
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: "30px",
              marginBottom: "24px",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)",
              textAlign: "center"
            }}
          >
            <div style={{ fontSize: "13px", color: "var(--on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "12px", fontWeight: 600 }}>
              Your Trust Score
            </div>
            <div style={{ fontSize: "56px", fontWeight: 700, color: "var(--primary)", marginBottom: "8px" }}>
              {profile.financialTrust.score}
            </div>
            <div style={{ fontSize: "20px", fontWeight: 600, color: "var(--on-surface)", marginBottom: "16px" }}>
              {trustTierEmoji[profile.financialTrust.tier.key]} {profile.financialTrust.tier.name}
            </div>
            <div
              style={{
                width: "100%",
                height: "8px",
                background: "var(--surface-container)",
                borderRadius: "4px",
                overflow: "hidden",
                marginBottom: "12px"
              }}
            >
              <div
                style={{
                  height: "100%",
                  background: trustTierColor[profile.financialTrust.tier.key],
                  width: `${getTierScore(profile.financialTrust.tier.key)}%`
                }}
              />
            </div>
            <div
              style={{
                fontSize: "13px",
                color: "var(--on-surface-variant)",
                lineHeight: "1.6",
                textAlign: "left",
                background: "var(--surface-container)",
                padding: "12px",
                borderRadius: "8px",
                marginTop: "12px"
              }}
            >
              <strong>What this means:</strong> This person is just starting to build their trust history. They've done a few transactions, but don't have a long track record yet. Think of it like someone new to doing business.
            </div>
          </div>

          {/* Info Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "16px",
              marginBottom: "24px"
            }}
          >
            {/* Verification */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)"
              }}
            >
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>✓</div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px", fontWeight: 600 }}>
                Verification Status
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#1f8a3f", marginBottom: "8px" }}>
                Verified
              </div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", lineHeight: "1.5" }}>
                Email & phone number confirmed
              </div>
            </div>

            {/* Current Debts */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)"
              }}
            >
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>💼</div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px", fontWeight: 600 }}>
                Current Debts
              </div>
              <div
                style={{
                  fontSize: "18px",
                  fontWeight: 700,
                  color: commitmentColor[profile.creditCommitments.level] ?? "inherit",
                  marginBottom: "8px"
                }}
              >
                {profile.creditCommitments.label}
              </div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", lineHeight: "1.5" }}>
                {profile.creditCommitments.activeCount} active agreement. Has room for more.
              </div>
            </div>

            {/* Auto Payments */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)"
              }}
            >
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>💳</div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px", fontWeight: 600 }}>
                Auto Payments
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--on-surface)", marginBottom: "8px" }}>
                {profile.standingOrder === "NOT_ENABLED" ? "Not Enabled" : profile.standingOrder}
              </div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", lineHeight: "1.5" }}>
                No automatic payment setup
              </div>
            </div>

            {/* Financial Capacity */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)"
              }}
            >
              <div style={{ fontSize: "24px", marginBottom: "12px" }}>🏦</div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "8px", fontWeight: 600 }}>
                Financial Capacity
              </div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#2f6fd0", marginBottom: "8px" }}>
                {profile.financialCapacity?.label ?? "Not available"}
              </div>
              <div style={{ fontSize: "12px", color: "var(--on-surface-variant)", lineHeight: "1.5" }}>
                Can handle medium amounts
              </div>
            </div>
          </div>

          {/* Recommendations */}
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: "30px",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.05)"
            }}
          >
            <div style={{ fontSize: "16px", fontWeight: 700, color: "var(--on-surface)", marginBottom: "8px" }}>
              What You Should Know
            </div>
            <div
              style={{
                fontSize: "12px",
                color: "#0055c8",
                background: "#d7e9ff",
                padding: "10px 12px",
                borderRadius: "8px",
                marginBottom: "20px",
                fontStyle: "italic",
                fontWeight: 500,
                borderLeft: "3px solid #0055c8"
              }}
            >
              These are insights based on real activity, not a decision maker
            </div>

            {/* Recommendations List - Unified Writeup */}
            <div style={{ paddingTop: "0", fontSize: "14px", lineHeight: "1.6", color: "var(--on-surface)" }}>
              <span style={{ marginRight: "8px", fontSize: "16px" }}>⚠️</span>
              <strong>Identity Check:</strong> Email and phone are verified, but they haven't connected a bank account yet. Completing full verification would increase confidence.
            </div>

            <div style={{ paddingTop: "12px", borderTop: "1px solid #e5e9ee", fontSize: "14px", lineHeight: "1.6", color: "var(--on-surface)" }}>
              <span style={{ marginRight: "8px", fontSize: "16px" }}>📈</span>
              <strong>Building Trust:</strong> This is someone early in their journey. They're new to Assist - give them a chance, but start with smaller amounts.
            </div>

            <div style={{ paddingTop: "12px", borderTop: "1px solid #e5e9ee", fontSize: "14px", lineHeight: "1.6", color: "var(--on-surface)" }}>
              <span style={{ marginRight: "8px", fontSize: "16px" }}>✅</span>
              <strong>Good News:</strong> They don't have a heavy debt record on Assist. They have capacity to take on new agreements.
            </div>

            <div style={{ paddingTop: "12px", borderTop: "1px solid #e5e9ee", fontSize: "14px", lineHeight: "1.6", color: "var(--on-surface)" }}>
              <span style={{ marginRight: "8px", fontSize: "16px" }}>⚡</span>
              <strong>Outstanding Payments:</strong> They have one or two payments that are still unpaid.
            </div>

            {/* Footer Disclaimer */}
            <div
              style={{
                fontSize: "14px",
                fontWeight: 700,
                color: "var(--on-surface)",
                background: "#ffe1de",
                border: "2px solid #c8322c",
                marginTop: "24px",
                padding: "16px",
                borderRadius: "8px",
                lineHeight: "1.6",
                textAlign: "center"
              }}
            >
              These insights are grounded in real activity; however, the decision to proceed with any agreement lies entirely with you.
            </div>
          </div>
        </>
      )}
    </div>
  );

  if (session) {
    return (
      <AppShell title="Trust Profile" subtitle="A simple view of someone's financial trustworthiness, based on their real activity">
        {content}
      </AppShell>
    );
  }

  return (
    <main className="shell">
      <section className="app-main">
        <header className="app-main-header">
          <div>
            <h1 className="app-main-title">Trust Profile</h1>
            <p className="app-main-subtitle">A simple view of someone's financial trustworthiness, based on their real activity</p>
          </div>
        </header>
        {content}
      </section>
    </main>
  );
}
