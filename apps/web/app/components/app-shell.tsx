"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useRequireSession, useSession } from "../lib/session";

type NavItem = { href: string; label: string; icon: string };
type NavSection = { title: string; items: NavItem[] };
type AccountType = "INDIVIDUAL" | "BUSINESS" | "COOPERATIVE";

const baseSection: NavSection = {
  title: "Overview",
  items: [
    { href: "/dashboard", label: "Home", icon: "⌂" },
    { href: "/wallet", label: "Wallet", icon: "₦" },
    { href: "/trust", label: "Trust Score", icon: "✓" },
  ],
};

const sectionsByType: Record<AccountType, NavSection[]> = {
  INDIVIDUAL: [
    baseSection,
    {
      title: "Network",
      items: [
        { href: "/groups", label: "Groups", icon: "◉" },
        { href: "/agreements", label: "Personal Lending", icon: "↔" },
      ],
    },
    {
      title: "Reports",
      items: [{ href: "/reports", label: "My Reports", icon: "!" }],
    },
  ],
  BUSINESS: [
    baseSection,
    {
      title: "Trade",
      items: [
        { href: "/trade-credit", label: "Trade Credit", icon: "▤" },
        { href: "/agreements", label: "Trade Agreements", icon: "↔" },
      ],
    },
    {
      title: "Reports",
      items: [{ href: "/reports", label: "My Reports", icon: "!" }],
    },
  ],
  COOPERATIVE: [
    baseSection,
    {
      title: "Community",
      items: [
        { href: "/cooperatives", label: "Cooperatives", icon: "◈" },
        { href: "/groups", label: "Groups", icon: "◉" },
      ],
    },
    {
      title: "Reports",
      items: [{ href: "/reports", label: "My Reports", icon: "!" }],
    },
  ],
};

const adminSection: NavSection = {
  title: "Administration",
  items: [{ href: "/admin", label: "Admin Oversight", icon: "★" }],
};

function readStoredAccountType(): AccountType {
  if (typeof window === "undefined") return "INDIVIDUAL";
  const raw = window.localStorage.getItem("assist.signup.accountType");
  if (raw === "BUSINESS" || raw === "COOPERATIVE" || raw === "INDIVIDUAL") {
    return raw;
  }
  return "INDIVIDUAL";
}

export function AppShell({
  title,
  subtitle,
  children,
  actions,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const { session, status } = useRequireSession();
  const { signOut } = useSession();
  const pathname = usePathname();
  const [accountType, setAccountType] = useState<AccountType>("INDIVIDUAL");

  // Account type lives in localStorage from the signup flow. Read it client-side
  // only to avoid hydration mismatch.
  useEffect(() => {
    setAccountType(readStoredAccountType());
  }, []);

  if (status === "loading" || !session) {
    return (
      <main className="shell">
        <div style={{ padding: 48, textAlign: "center", color: "var(--on-surface-variant)" }}>Loading…</div>
      </main>
    );
  }

  const isPlatformAdmin = session.user.role === "PLATFORM_ADMIN";
  const sections = sectionsByType[accountType];

  return (
    <main className="app-shell">
      <aside className="app-sidebar">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>Assist NG</strong>
            <small>Trust Infrastructure</small>
          </span>
        </div>

        <div className="app-sidebar-type-chip" aria-label="Account type">
          {accountType.charAt(0) + accountType.slice(1).toLowerCase()}
        </div>

        <nav className="app-sidebar-nav">
          {sections.map((section) => (
            <div className="app-nav-group" key={section.title}>
              <p className="app-nav-section">{section.title}</p>
              {section.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`app-nav-link${pathname?.startsWith(item.href) ? " active" : ""}`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
          {isPlatformAdmin ? (
            <div className="app-nav-group">
              <p className="app-nav-section">{adminSection.title}</p>
              {adminSection.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`app-nav-link${pathname?.startsWith(item.href) ? " active" : ""}`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </nav>

        <div className="app-sidebar-footer">
          <div className="app-sidebar-user">
            <strong>
              {session.user.firstName} {session.user.lastName}
            </strong>
            <small>{session.user.email}</small>
            <small>
              {session.user.role} · {session.user.verificationLevel}
            </small>
          </div>
          <button className="ghost-button" onClick={signOut} style={{ width: "100%", marginTop: 8 }} type="button">
            Sign out
          </button>
        </div>
      </aside>

      <section className="app-main">
        <header className="app-main-header">
          <div>
            <h1 className="app-main-title">{title}</h1>
            {subtitle ? <p className="app-main-subtitle">{subtitle}</p> : null}
          </div>
          {actions ? <div>{actions}</div> : null}
        </header>
        {children}
      </section>
    </main>
  );
}
