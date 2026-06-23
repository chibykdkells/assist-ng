"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { AssistScoreResponse } from "@assist/shared";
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
          Your Assist Trust Score (ATS) is a number between 0 and 100 that reflects how reliably you participate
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
          The total is rounded to a single 0–100 number, plus a <em>confidence</em> rating that reflects how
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

export default function TrustPage() {
  const { session } = useSession();
  const [score, setScore] = useState<AssistScoreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    getMyAssistScore(session.tokens.accessToken)
      .then(setScore)
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Failed to load score."));
  }, [session]);

  return (
    <AppShell title="Trust Score" subtitle="Your verifiable financial reputation, scored from 0 to 100.">
      {error ? <p className="form-error">{error}</p> : null}
      {!score ? (
        <div className="pp-card">Loading…</div>
      ) : (
        <>
          <div className="trust-hero-row">
            <div className="trust-score-hero">
              <div className="trust-tier-badge-row">
                <span className="trust-tier-dot" />
                <span>{tierCopy[score.score.verificationLevel]?.label}</span>
              </div>
              <div className="trust-gauge-circle">
                <strong>{score.score.score}</strong>
                <small>/ 100</small>
              </div>
              <span className="trust-gauge-caption">Trust Score</span>
              <span className="status-pill completed">{score.score.confidence} confidence</span>
            </div>
            <div className="trust-breakdown-card">
              <h3>ATS Breakdown</h3>
              <div className="trust-breakdown-grid">
                {[
                  { label: "Identity", value: score.score.components.identityTrust, max: 20 },
                  { label: "Reliability", value: score.score.components.contributionReliability, max: 35 },
                  { label: "Community", value: score.score.components.communityTrust, max: 15 }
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
                {score.events.slice(0, 8).map((event) => (
                  <div className="pp-list-row" key={event.id}>
                    <div className="pp-list-icon">{event.points >= 0 ? "+" : "−"}</div>
                    <div className="pp-list-body">
                      <strong>{event.eventType}</strong>
                      <small>{new Date(event.createdAt).toLocaleString()}</small>
                    </div>
                    <strong
                      style={{
                        color: event.points >= 0 ? "var(--on-primary-container)" : "var(--on-error-container)"
                      }}
                    >
                      {event.points > 0 ? `+${event.points}` : event.points}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </AppShell>
  );
}
