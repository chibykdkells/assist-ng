"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { TrustSearchResult } from "@assist/shared";
import { AppShell } from "../../components/app-shell";
import { searchTrustProfiles } from "../../lib/api";
import { useSession } from "../../lib/session";

const commitmentColor: Record<string, string> = {
  MINIMAL: "#2f9e6f",
  LOW: "#2f9e6f",
  MODERATE: "#2f6fd0",
  HIGH: "#c07d1a",
  VERY_HIGH: "#b0402a"
};

function ResultCard({ result }: { result: TrustSearchResult }) {
  const handle = result.assistId ?? result.userId;
  return (
    <Link className="trust-result-card" href={`/trust/profile/${handle}`} style={{ textDecoration: "none" }}>
      <div className="trust-result-avatar">{result.initials}</div>
      <div className="trust-result-body">
        <div className="trust-result-name-row">
          <strong>{result.displayName}</strong>
          {result.verified ? <span className="trust-result-verified">✓ Verified</span> : null}
        </div>
        <span className="trust-result-kind">{result.kind === "BUSINESS" ? "Business" : "Individual"}</span>
        <div className="trust-result-meta">
          <span>
            Financial Trust:{" "}
            <strong>{result.financialTrust.score !== null ? result.financialTrust.tierName : "Unrated"}</strong>
          </span>
          {result.creditCommitments ? (
            <span>
              Commitments:{" "}
              <strong style={{ color: commitmentColor[result.creditCommitments.level] ?? "inherit" }}>
                {result.creditCommitments.label}
              </strong>
            </span>
          ) : null}
        </div>
      </div>
      <span className="trust-result-chevron" aria-hidden="true">
        →
      </span>
    </Link>
  );
}

export default function TrustSearchPage() {
  const router = useRouter();
  const { session } = useSession();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TrustSearchResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || query.trim().length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const data = await searchTrustProfiles(session.tokens.accessToken, query.trim());
      setResults(data.results);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      title="Trust Search"
      subtitle="Look someone up before you lend, sell on credit, or transact — by name, phone, business, or Assist ID."
    >
      <div style={{ marginBottom: "16px" }}>
        <button
          onClick={() => router.back()}
          type="button"
          style={{
            background: "transparent",
            border: "none",
            color: "var(--primary)",
            fontSize: "24px",
            cursor: "pointer",
            padding: "8px",
            fontWeight: "700"
          }}
          title="Go back"
        >
          ←
        </button>
      </div>
      <form className="trust-search-bar" onSubmit={run}>
        <input
          aria-label="Search Trust Profiles"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, phone, business, or AST-XXXXXXXX"
          value={query}
        />
        <button className="pp-pill-button primary" disabled={loading || query.trim().length < 2} type="submit">
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {error ? <p className="form-error">{error}</p> : null}

      {results === null ? (
        <p className="trust-search-hint">
          Assist informs — it never decides. Search results show verified trust indicators only, never amounts,
          balances, or transaction history.
        </p>
      ) : results.length === 0 ? (
        <div className="pp-card">No profiles matched “{query.trim()}”.</div>
      ) : (
        <div className="trust-result-list">
          {results.map((result) => (
            <ResultCard key={result.userId} result={result} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
