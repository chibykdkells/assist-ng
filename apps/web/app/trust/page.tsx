"use client";

import { useEffect, useState, type ReactNode } from "react";
import { atsEventLabel, atsEventPoints, type AssistScoreResponse } from "@assist/shared";
import { AppShell } from "../components/app-shell";
import { getMyAssistScore } from "../lib/api";
import { useSession } from "../lib/session";

const trustExplainerSections: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "what",
    title: "What is the Assist Trust Score?",
    body: (
      <>
        <p>
          Your Assist Trust Score (ATS) is a number on a 0 to 1000 scale that reflects how reliably you participate
          in financial commitments on ASSIST — repaying loans on time, contributing to groups, completing
          identity checks, and earning the trust of people you transact with.
        </p>
        <p>
          It's not a credit score from a bureau. It's a portable reputation you build yourself, anchored in
          verifiable events on the platform.
        </p>
      </>
    ),
  },
  {
    id: "how",
    title: "How is it calculated?",
    body: (
      <>
        <p>The score is made up of three weighted components:</p>
        <ul className="trust-explainer-list">
          <li>
            <strong>Identity Trust (up to 20 points)</strong> — earned by completing each verification tier
            (Level 0 → Level 3): email and phone, government ID, financial profile, and demonstrated conduct.
          </li>
          <li>
            <strong>Contribution Reliability (up to 35 points)</strong> — earned by paying group contributions
            on time, repaying personal lending agreements before the due date, and avoiding defaults.
          </li>
          <li>
            <strong>Community Trust (up to 15 points)</strong> — earned by being vouched for inside groups and
            cooperatives you belong to, and by your visible track record with the people you transact with.
          </li>
        </ul>
        <p>
          The total is shown as a single 0 to 1000 score, plus a <em>confidence</em> rating that reflects how
          much activity we've actually observed. Brand new accounts start with low confidence even at a
          decent score.
        </p>
      </>
    ),
  },
  {
    id: "increase",
    title: "How do I increase my score?",
    body: (
      <ul className="trust-explainer-list">
        <li>Complete the next verification level you haven't unlocked yet (each tier adds Identity Trust).</li>
        <li>Pay every group contribution before its due date — consistency matters more than the amount.</li>
        <li>
          Repay personal lending agreements early or on time. Early repayments earn a small bonus; late
          repayments cost more than they save.
        </li>
        <li>Stay in your groups and cooperatives long term — Community Trust accrues with tenure and good standing.</li>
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
    title: "What does ASSIST NOT use?",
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
      <h2 className="pp-section-title">Understanding your Trust Score</h2>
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

// Trust Score v2 tier identity (0–1000). Matches the mobile tier chip.
const trustTierMeta: Record<string, { emoji: string; color: string }> = {
  BUILDING: { emoji: "🌱", color: "#4f9a6c" },
  TRUSTED: { emoji: "🤝", color: "#2b8cb0" },
  RELIABLE: { emoji: "⭐", color: "#2f6fd0" },
  PILLAR: { emoji: "🏛️", color: "#5b54cc" },
  GUARDIAN: { emoji: "👑", color: "#bf9834" }
};

export default function TrustPage() {
  const { session } = useSession();
  const [score, setScore] = useState<AssistScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isBusiness = session?.user.role === "GROUP_ADMIN";

  useEffect(() => {
    if (!session) return;
    getMyAssistScore(session.tokens.accessToken)
      .then(setScore)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load score."));
  }, [session]);

  return (
    <AppShell
      title="Trust Score"
      subtitle={
        isBusiness
          ? "Your business trust rating from 0 to 1000. Get verified and complete trade deals to climb."
          : "Your trust rating from 0 to 1000. Get verified and pay on time to climb."
      }
    >
      {error ? <p className="form-error">{error}</p> : null}
      {!score ? (
        <div className="pp-card">Loading…</div>
      ) : (
        <>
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
              <span className="trust-gauge-caption">Trust Score</span>
              {score.score.nextTier ? (
                <span className="status-pill completed">
                  {score.score.pointsToNextTier} pts to {score.score.nextTier.name}
                </span>
              ) : (
                <span className="status-pill completed">Top tier reached</span>
              )}
            </div>
            <div className="trust-breakdown-card">
              <h3>Score Breakdown</h3>
              <div className="trust-breakdown-grid">
                {[
                  { label: "Account & ID", value: score.score.components.identityWallet, max: 150 },
                  {
                    label: isBusiness ? "Trade & repayments" : "Paying on time",
                    value: score.score.components.contributionReliability,
                    max: 320
                  },
                  { label: "Trusted by others", value: score.score.components.communityTrust, max: 110 },
                  { label: "Time & activity", value: score.score.components.tenureDepth, max: 70 },
                  { label: "Bank link", value: score.score.components.financialStability, max: 50 }
                ].map((item) => (
                  <div className="trust-breakdown-item" key={item.label}>
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                    <div className="trust-breakdown-track">
                      <div
                        className="trust-breakdown-fill"
                        style={{ width: `${Math.max(0, Math.min(100, (item.value / item.max) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <TrustExplainerAccordion />

          <div className="pp-section">
            <h2 className="pp-section-title">Verification Framework</h2>
            <div className="verification-grid">
              {tierOrder.map((tier, index) => {
                const currentIndex = tierOrder.indexOf(score.score.verificationLevel);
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
          </div>

          {score.events.length ? (
            <div className="pp-section">
              <h2 className="pp-section-title">Recent score events</h2>
              <div className="pp-list">
                {score.events.slice(0, 8).map((event) => {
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
            </div>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
