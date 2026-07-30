"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { atsEventLabel, atsEventPoints, type AssistScoreResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { getMyAssistScore } from "../lib/api";
import { useSession } from "../lib/session";

const trustExplainerSections: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "what",
    title: "What is your Trust Profile?",
    body: (
      <>
        <p>
          Your Trust Profile carries your Financial Trust — a number on a 0 to 1000 scale that reflects how
          reliably you take part in financial commitments on Assist: paying on time, contributing to groups,
          completing identity checks, and completing the deals you provide to others.
        </p>
        <p>
          It's not a credit score from a bureau. It's a portable reputation you build yourself, anchored in
          verifiable events on the platform — one you can confidently share with anyone you transact with.
        </p>
      </>
    ),
  },
  {
    id: "how",
    title: "How is it calculated?",
    body: (
      <>
        <p>
          Everyone starts at a base of 300 and earns up to 700 more (to a maximum of 1000) across five
          components:
        </p>
        <ul className="trust-explainer-list">
          <li>
            <strong>Identity Verification</strong> — email and phone, then government ID or a verified business,
            and demonstrated conduct over time.
          </li>
          <li>
            <strong>Payment &amp; Deal History</strong> — every transaction scores <em>both sides</em>: you earn
            for paying on time, and you also earn for completing the deals you provide (as a lender, landlord,
            service provider, or supplier).
          </li>
          <li>
            <strong>Community Participation</strong> — being vouched for by people you transact with, and running
            groups to clean completion.
          </li>
          <li>
            <strong>Platform Activity</strong> — how long you've been active and the breadth of groups and deals
            you take part in.
          </li>
          <li>
            <strong>Bank Connection</strong> — optional bank-link stability signals (coming soon).
          </li>
        </ul>
        <p>
          The total is shown as a single 0 to 1000 score, plus a <em>confidence</em> rating that reflects how
          much activity we've actually observed. Brand new accounts start with low confidence even at a decent
          score.
        </p>
      </>
    ),
  },
  {
    id: "increase",
    title: "How do I increase my score?",
    body: (
      <ul className="trust-explainer-list">
        <li>Complete the next verification level you haven't unlocked yet (each tier adds Identity Verification points).</li>
        <li>Pay every group contribution and agreement before its due date — consistency matters more than the amount.</li>
        <li>
          Complete the deals you provide — as a lender, landlord, service provider, or supplier — and see them
          settled. You earn trust for both paying and being paid.
        </li>
        <li>Stay in your groups and cooperatives long term — Platform Activity accrues with tenure and good standing.</li>
        <li>Accept verification or vouching requests from members who know you in real life.</li>
      </ul>
    ),
  },
  {
    id: "deduct",
    title: "What causes deductions?",
    body: (
      <ul className="trust-explainer-list">
        <li>Missing a contribution payment past its grace period (the severity depends on the group's enforcement mode).</li>
        <li>Defaulting on a personal lending agreement — recovery from the wallet is automatic and the score impact is significant.</li>
        <li>Repeated late payments, even if eventually paid — they reduce Contribution Reliability over time.</li>
        <li>Being removed from a group or cooperative for misconduct after a governance vote.</li>
        <li>Confirmed fraud or harassment reports against you reduce Community Trust immediately.</li>
      </ul>
    ),
  },
  {
    id: "privacy",
    title: "What does Assist NOT use?",
    body: (
      <p>
        We never store your raw NIN, BVN, or ID document images. We only keep the derived verification result
        (verified / not verified) and the timestamp. Your score is calculated entirely from your activity on the
        platform — not from data sold by third parties.
      </p>
    ),
  },
];

function TrustExplainerAccordion() {
  const [openId, setOpenId] = useState<string | null>("what");
  return (
    <div className="pp-section">
      <h2 className="pp-section-title">Understanding your Trust Profile</h2>
      <div className="trust-accordion">
        {trustExplainerSections.map((section) => {
          const isOpen = openId === section.id;
          return (
            <div className={`trust-accordion-item${isOpen ? " open" : ""}`} key={section.id}>
              <button
                aria-expanded={isOpen}
                className="trust-accordion-trigger"
                onClick={() => setOpenId(isOpen ? null : section.id)}
                type="button"
              >
                <span>{section.title}</span>
                <span aria-hidden="true" className="trust-accordion-chevron">{isOpen ? "−" : "+"}</span>
              </button>
              {isOpen ? <div className="trust-accordion-body">{section.body}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const tierCopy: Record<string, { label: string; description: string }> = {
  LEVEL_0: { label: "Registered", description: "Basic account activation: email and phone confirmed." },
  LEVEL_1: { label: "Identity Verified", description: "Government ID and biometric checks complete." },
  LEVEL_2: { label: "Financial Profile", description: "Bank ownership confirmed and transaction history reviewed." },
  LEVEL_3: { label: "Trust Verified", description: "Earned through demonstrated financial conduct over time." }
};
const tierOrder = ["LEVEL_0", "LEVEL_1", "LEVEL_2", "LEVEL_3"];

// Trust Profile levels (0–1000). Colours deepen through the platform's brand
// blue as trust grows, with gold reserved for the aspirational top level.
// Matches the mobile tier chip.
const trustTierMeta: Record<string, { emoji: string; color: string }> = {
  NEW: { emoji: "🌱", color: "#4f8aff" },
  GROWING: { emoji: "🌿", color: "#0070e0" },
  ESTABLISHED: { emoji: "🤝", color: "#003087" },
  TRUSTED: { emoji: "⭐", color: "#0055c8" },
  PREMIER: { emoji: "👑", color: "#d97757" }
};

// Credit-commitment band → colour. Low commitments read calm/green; heavy
// commitments read amber — a signal, not a judgement.
const commitmentMeta: Record<string, { color: string }> = {
  MINIMAL: { color: "#2f9e6f" },
  LOW: { color: "#2f9e6f" },
  MODERATE: { color: "#2f6fd0" },
  HIGH: { color: "#c07d1a" },
  VERY_HIGH: { color: "#b0402a" }
};

function ShareProfileCard({ assistId }: { assistId: string }) {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/trust/profile/${assistId}`
      : `/trust/profile/${assistId}`;
  const displayId = assistId.replace(/^AST-/, "AT");

  async function copyId() {
    try {
      await navigator.clipboard.writeText(displayId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      /* clipboard blocked — the ID is shown for manual copy */
    }
  }

  async function shareProfile() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "My Assist Trust Profile",
          text: "Check out my trust profile on Assist",
          url: shareUrl
        });
      } catch (error) {
        // User cancelled share dialog
        if (error instanceof Error && error.name !== "AbortError") {
          fallbackCopyLink();
        }
      }
    } else {
      // Fallback for browsers without Web Share API
      fallbackCopyLink();
    }
  }

  async function fallbackCopyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div className="pp-section">
      <div className="pp-card trust-share-card">
        <div className="trust-share-body">
          <span className="trust-share-eyebrow">Your Assist Profile</span>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <strong className="trust-share-id">{displayId}</strong>
            <button
              onClick={copyId}
              type="button"
              style={{
                background: "transparent",
                border: "1px solid var(--outline)",
                borderRadius: "4px",
                padding: "4px 8px",
                fontSize: "12px",
                cursor: "pointer",
                color: "var(--on-surface-variant)",
                fontWeight: 500
              }}
              title="Copy Trust ID"
            >
              {copiedId ? "✓" : "Copy"}
            </button>
          </div>
          <small>Share your trust profile with others, or search to view others' trust profiles.</small>
        </div>
        <div className="trust-share-actions">
          <button className="pp-pill-button primary" onClick={shareProfile} type="button">
            {copiedLink ? "Copied ✓" : "📤 Share Profile"}
          </button>
          <Link className="pp-pill-button ghost" href="/trust/search" style={{ textDecoration: "none" }}>
            Search profiles
          </Link>
        </div>
      </div>
    </div>
  );
}

function VerificationFrameworkAccordion({ verificationLevel }: { verificationLevel: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const currentIndex = tierOrder.indexOf(verificationLevel);

  return (
    <div className="pp-section">
      <button
        className="trust-accordion-trigger trust-section-accordion-trigger"
        onClick={() => setIsOpen(!isOpen)}
        type="button"
        aria-expanded={isOpen}
      >
        <span>Verification Framework</span>
        <span aria-hidden="true" className="trust-accordion-chevron">{isOpen ? "−" : "+"}</span>
      </button>
      {isOpen ? (
        <div className="verification-grid" style={{ marginTop: "16px" }}>
          {tierOrder.map((tier, index) => {
            const isCompleted = index < currentIndex;
            const isActive = index === currentIndex;
            const isLocked = index > currentIndex;
            const copy = tierCopy[tier];
            return (
              <div
                className={`verification-tier-card${isActive ? " active" : ""}${isLocked ? " locked" : ""}`}
                key={tier}
              >
                <span className="verification-tier-level">Level {index}</span>
                <span className="verification-tier-name">{copy.label}</span>
                <p className="verification-tier-description">{copy.description}</p>
                <span
                  className={`verification-tier-status${isCompleted ? " completed" : ""}${isLocked ? " locked" : ""}`}
                >
                  {isCompleted ? "Completed" : isActive ? "Current tier" : "Locked"}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function RecentEventsAccordion({ events }: { events: AssistScoreResponse["events"] }) {
  const [isOpen, setIsOpen] = useState(false);

  if (!events.length) return null;

  return (
    <div className="pp-section">
      <button
        className="trust-accordion-trigger trust-section-accordion-trigger"
        onClick={() => setIsOpen(!isOpen)}
        type="button"
        aria-expanded={isOpen}
      >
        <span>Recent score events</span>
        <span aria-hidden="true" className="trust-accordion-chevron">{isOpen ? "−" : "+"}</span>
      </button>
      {isOpen ? (
        <div className="pp-list" style={{ marginTop: "16px" }}>
          {events.slice(0, 12).map((event) => {
            const pts = atsEventPoints(event.eventType, event.points);
            return (
              <div className="pp-list-row" key={event.id}>
                <div className="pp-list-icon">{pts >= 0 ? "+" : "−"}</div>
                <div className="pp-list-body">
                  <strong>{atsEventLabel(event.eventType)}</strong>
                  <small>{new Date(event.createdAt).toLocaleString()}</small>
                </div>
                <strong
                  style={{
                    color: pts >= 0 ? "var(--on-primary-container)" : "var(--on-error-container)"
                  }}
                >
                  {pts > 0 ? `+${pts}` : pts}
                </strong>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export default function TrustPage() {
  const { session } = useSession();
  const [score, setScore] = useState<AssistScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const isBusiness = session?.user.role === "GROUP_ADMIN";

  useEffect(() => {
    if (!session) return;
    getMyAssistScore(session.tokens.accessToken)
      .then(setScore)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load score."));
  }, [session]);

  return (
    <AppShell
      title="Trust Profile"
      subtitle={
        isBusiness
          ? "Your portable financial trust from 0 to 1000. Get verified and complete deals you provide to climb."
          : "Your portable financial trust from 0 to 1000. Get verified, pay on time, and complete deals to climb."
      }
    >
      {error ? <p className="form-error">{error}</p> : null}
      {!score ? (
        <div className="pp-card">Loading…</div>
      ) : (
        <>
          <ShareProfileCard assistId={score.score.assistId} />

          <div className="trust-hero-row">
            <div className="trust-score-hero">
              <div className="trust-tier-badge-row" style={{ color: trustTierMeta[score.score.tier.key].color }}>
                <span>{trustTierMeta[score.score.tier.key].emoji}</span>
                <span>{score.score.tier.name}</span>
              </div>
              <div className="trust-gauge-circle">
                <strong>{score.score.score}</strong>
                <small>points</small>
              </div>
              <span className="trust-gauge-caption">Financial Trust</span>
              {score.score.nextTier ? (
                <span className="status-pill completed">
                  {score.score.pointsToNextTier} pts to {score.score.nextTier.name}
                </span>
              ) : (
                <span className="status-pill completed">Top level reached</span>
              )}
            </div>
            <div className="trust-breakdown-card">
              <div style={{ marginBottom: "12px", paddingBottom: "12px", borderBottom: "1px solid var(--outline-variant)" }}>
                <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700 }}>Score Components</h3>
              </div>
              {[
                {
                  label: "Identity",
                  value: score.score.components.identityWallet,
                  max: 150,
                },
                {
                  label: "Payment History",
                  value: score.score.components.contributionReliability,
                  max: 320,
                },
                {
                  label: "Community",
                  value: score.score.components.communityTrust,
                  max: 110,
                },
                {
                  label: "Activity",
                  value: score.score.components.tenureDepth,
                  max: 70,
                },
                {
                  label: "Bank",
                  value: score.score.components.financialStability,
                  max: 50,
                }
              ].map((item) => (
                <div key={item.label} style={{ marginBottom: "10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--on-surface-variant)" }}>{item.label}</span>
                    <strong style={{ fontSize: "13px", color: "var(--on-surface)" }}>
                      {item.value} / {item.max}
                    </strong>
                  </div>
                  <div style={{ height: "4px", backgroundColor: "var(--outline-variant)", borderRadius: "2px", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        backgroundColor: trustTierMeta[score.score.tier.key].color,
                        width: `${Math.max(0, Math.min(100, (item.value / item.max) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pp-section">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "var(--on-surface)" }}>
                <span style={{ marginRight: "6px", color: commitmentMeta[score.score.creditCommitments.level]?.color ?? "var(--primary)" }}>●</span>
                {score.score.creditCommitments.label} Commitments
              </h3>
              <small style={{ color: "var(--on-surface-variant)", fontSize: "12px" }}>Active obligations</small>
            </div>
          </div>

          {score.score.recommendations.length ? (
            <div className="pp-section">
              <h2 className="pp-section-title">Profile Insights</h2>
              <div className="trust-reco-list">
                {score.score.recommendations.slice(0, 2).map((reco, index) => (
                  <div className={`trust-reco-item trust-reco-item--${reco.tone}`} key={`${reco.text}-${index}`}>
                    <span className="trust-reco-dot" aria-hidden="true" />
                    <span>{reco.text}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {score.score.improvements.length ? (
            <div className="pp-section">
              <h2 className="pp-section-title">Quick Wins</h2>
              {score.score.improvements.slice(0, 1).map((step) => (
                <div className="trust-improve-card" key={step.id}>
                  <div className="trust-improve-head">
                    <strong>{step.title}</strong>
                    <span className="trust-improve-points">+{step.points}</span>
                  </div>
                  <p style={{ fontSize: "13px", margin: "6px 0" }}>{step.reason}</p>
                  <span className="trust-improve-effort">⏱ {step.effort}</span>
                </div>
              ))}
            </div>
          ) : null}

          <button
            onClick={() => setBreakdownOpen(!breakdownOpen)}
            style={{
              marginTop: "32px",
              padding: "12px 0",
              borderBottom: "1px solid var(--outline-variant)",
              display: "flex",
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              width: "100%",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "var(--on-surface)",
              font: "inherit",
              textAlign: "left",
            }}
          >
            <h2 className="pp-section-title" style={{ margin: 0 }}>See More</h2>
            <span style={{ fontSize: "18px", fontWeight: 700, color: "var(--on-surface-variant)" }}>
              {breakdownOpen ? "−" : "+"}
            </span>
          </button>

          {breakdownOpen ? (
            <>
              {score.score.recommendations.length > 2 ? (
                <div className="pp-section">
                  <h3 className="pp-section-title">All Insights</h3>
                  <div className="trust-reco-list">
                    {score.score.recommendations.map((reco, index) => (
                      <div className={`trust-reco-item trust-reco-item--${reco.tone}`} key={`${reco.text}-${index}`}>
                        <span className="trust-reco-dot" aria-hidden="true" />
                        <span>{reco.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {score.score.improvements.length > 1 ? (
                <div className="pp-section">
                  <h3 className="pp-section-title">All Next Steps</h3>
                  <div className="trust-improve-grid">
                    {score.score.improvements.map((step) => (
                      <div className="trust-improve-card" key={step.id}>
                        <div className="trust-improve-head">
                          <strong>{step.title}</strong>
                          <span className="trust-improve-points">+{step.points}</span>
                        </div>
                        <p>{step.reason}</p>
                        <span className="trust-improve-effort">⏱ {step.effort}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <VerificationFrameworkAccordion verificationLevel={score.score.verificationLevel} />

              <RecentEventsAccordion events={score.events} />

              <TrustExplainerAccordion />
            </>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
