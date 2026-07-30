"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { NotificationsListResponse, PublicNotification } from "@assist/shared";
import { accountTypeFromRole, type AccountType } from "../lib/account-type";
import { getNotifications, markNotificationRead } from "../lib/api";
import { useRequireSession, useSession } from "../lib/session";

type NavItem = { href: string; label: string; icon: string; tone: NavTone };
type NavSection = { title: string; items: NavItem[] };
type NavTone = "software" | "deposit" | "food" | "office" | "health" | "utilities" | "transport" | "neutral";

const baseSection: NavSection = {
  title: "Overview",
  items: [
    { href: "/dashboard", label: "Home", icon: "⌂", tone: "software" },
    { href: "/wallet", label: "Wallet", icon: "₦", tone: "health" },
    { href: "/trust", label: "Trust Profile", icon: "✓", tone: "office" },
  ],
};

// Businesses collect into their own bank account (Mono link) — no Assist
// wallet for this account type, so their overview omits it.
const businessOverviewSection: NavSection = {
  title: "Overview",
  items: [
    { href: "/dashboard", label: "Home", icon: "⌂", tone: "software" },
    { href: "/trust", label: "Trust Profile", icon: "✓", tone: "office" },
  ],
};

const sectionsByType: Record<AccountType, NavSection[]> = {
  INDIVIDUAL: [
    baseSection,
    {
      title: "Network",
      items: [
        { href: "/groups", label: "Groups", icon: "◉", tone: "food" },
        // Not "Personal Lending" any more: the same flow now issues tenancy,
        // service, installment and salary-advance agreements too.
        { href: "/agreements", label: "Agreements", icon: "↔", tone: "office" },
      ],
    },
    {
      title: "Support",
      items: [{ href: "/reports", label: "Support", icon: "!", tone: "transport" }],
    },
  ],
  BUSINESS: [
    businessOverviewSection,
    {
      title: "Trade",
      items: [
        { href: "/send-invoice", label: "Send Invoice", icon: "🧾", tone: "software" },
        { href: "/debtors", label: "Debtors", icon: "💸", tone: "transport" },
        { href: "/customers", label: "Customers", icon: "C", tone: "food" },
        { href: "/documents", label: "Documents", icon: "🗂", tone: "office" },
        { href: "/trade-credit", label: "Trade Agreements", icon: "▤", tone: "utilities" },
        { href: "/branches", label: "Branches", icon: "◫", tone: "health" },
      ],
    },
    {
      title: "Support",
      items: [{ href: "/reports", label: "Support", icon: "!", tone: "transport" }],
    },
  ],
  COOPERATIVE: [
    baseSection,
    {
      title: "Community",
      items: [
        { href: "/cooperatives", label: "Cooperatives", icon: "◈", tone: "office" },
        { href: "/groups", label: "Contribution Circles", icon: "◉", tone: "food" },
      ],
    },
    {
      title: "Support",
      items: [{ href: "/reports", label: "Support", icon: "!", tone: "transport" }],
    },
  ],
};

const adminSection: NavSection = {
  title: "Administration",
  items: [{ href: "/admin", label: "Admin Oversight", icon: "★", tone: "food" }],
};

// Branch staff get a focused surface scoped to their own branch — no owner-only
// management (branch/staff admin, cross-branch reports).
const staffSections: NavSection[] = [
  {
    title: "My branch",
    items: [
      { href: "/dashboard", label: "Home", icon: "⌂", tone: "software" },
      { href: "/branches", label: "My Branch", icon: "◫", tone: "health" },
    ],
  },
  {
    title: "Trade",
    items: [
      { href: "/send-invoice", label: "Send Invoice", icon: "🧾", tone: "software" },
      { href: "/debtors", label: "Debtors", icon: "💸", tone: "transport" },
      { href: "/customers", label: "Customers", icon: "C", tone: "food" },
      { href: "/documents", label: "Documents", icon: "🗂", tone: "office" },
      { href: "/trade-credit", label: "Trade Agreements", icon: "▤", tone: "utilities" },
    ],
  },
];

function notificationTone(type: string): "info" | "warning" | "success" | "danger" {
  const t = type.toUpperCase();
  if (t.includes("DEFAULT") || t.includes("OVERDUE") || t.includes("RECOVERY") || t.includes("FRAUD")) return "danger";
  if (t.includes("REMIND") || t.includes("PENDING") || t.includes("DUE") || t.includes("REVIEW")) return "warning";
  if (t.includes("PAID") || t.includes("VERIFIED") || t.includes("COMPLETED") || t.includes("APPROVED")) return "success";
  return "info";
}

function notificationIcon(tone: "info" | "warning" | "success" | "danger") {
  return { info: "i", warning: "⚠", success: "✓", danger: "!" }[tone];
}

function NotificationBell({ accessToken }: { accessToken: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<NotificationsListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  async function reload() {
    try {
      const next = await getNotifications(accessToken, { take: 10 });
      setData(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to load notifications.");
    }
  }

  useEffect(() => {
    reload();
    const interval = window.setInterval(reload, 60_000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onEsc(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  async function onMarkRead(notification: PublicNotification) {
    if (notification.readAt) return;
    setBusyId(notification.id);
    try {
      await markNotificationRead(accessToken, notification.id);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Failed to mark read.");
    } finally {
      setBusyId(null);
    }
  }

  const unread = data?.unreadCount ?? 0;

  return (
    <div className="notification-bell-wrap" ref={containerRef}>
      <button
        aria-label={`Notifications, ${unread} unread`}
        className={`notification-bell${unread > 0 ? " has-unread" : ""}`}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <span aria-hidden="true">🔔</span>
        {unread > 0 ? <span className="notification-bell-badge">{unread > 9 ? "9+" : unread}</span> : null}
      </button>
      {open ? (
        <div className="notification-panel" role="dialog" aria-label="Notifications">
          <div className="notification-panel-head">
            <strong>Notifications</strong>
            {unread > 0 ? <span className="pill warning">{unread} unread</span> : null}
          </div>
          {error ? <p className="form-error" style={{ margin: "0 16px 12px" }}>{error}</p> : null}
          {!data ? (
            <div className="notification-panel-empty">Loading…</div>
          ) : data.notifications.length === 0 ? (
            <div className="notification-panel-empty">
              <div className="notification-panel-empty-icon">🔕</div>
              <strong>You're all caught up</strong>
              <p>New notifications will appear here.</p>
            </div>
          ) : (
            <div className="notification-panel-list">
              {data.notifications.map((notification) => {
                const tone = notificationTone(notification.type);
                const icon = notificationIcon(tone);
                const isUnread = !notification.readAt;
                return (
                  <button
                    className={`notification-row${isUnread ? " unread" : ""}`}
                    disabled={busyId === notification.id}
                    key={notification.id}
                    onClick={() => onMarkRead(notification)}
                    type="button"
                  >
                    <span className={`cat-badge ${tone === "info" ? "software" : tone === "warning" ? "food" : tone === "success" ? "health" : "transport"}`}>
                      {icon}
                    </span>
                    <span className="notification-row-body">
                      <strong>{notification.title || notification.type}</strong>
                      {notification.body ? <small>{notification.body}</small> : null}
                      <time>{new Date(notification.createdAt).toLocaleString()}</time>
                    </span>
                    {isUnread ? <span className="notification-row-dot" aria-label="Unread" /> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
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
  const { session, status, hydrated } = useRequireSession();
  const { signOut } = useSession();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile nav drawer whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Account type is derived from the server-persisted user role — the source
  // of truth set at registration.
  const accountType = accountTypeFromRole(session?.user.role);

  if (!hydrated || status === "loading" || !session) {
    return (
      <main className="shell">
        <div style={{ padding: 48, textAlign: "center", color: "var(--on-surface-variant)" }}>Loading…</div>
      </main>
    );
  }

  const isPlatformAdmin = session.user.role === "PLATFORM_ADMIN";
  const isStaff = session.user.role === "BUSINESS_STAFF";
  const sections = isStaff ? staffSections : sectionsByType[accountType];
  const accountLabel = isStaff ? "Staff" : accountType.charAt(0) + accountType.slice(1).toLowerCase();

  return (
    <main className={`app-shell${menuOpen ? " menu-open" : ""}`}>
      <div className="app-mobilebar">
        <button
          className="app-mobilebar-burger"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          type="button"
        >
          {menuOpen ? "✕" : "☰"}
        </button>
        <div className="app-mobilebar-brand">
          <span className="brand-mark">A</span>
          <strong>Assist</strong>
        </div>
        <NotificationBell accessToken={session.tokens.accessToken} />
      </div>

      <div
        className="app-drawer-overlay"
        onClick={() => setMenuOpen(false)}
        aria-hidden="true"
      />

      <aside className="app-sidebar">
        <div className="brand-block">
          <span className="brand-mark">A</span>
          <span>
            <strong>Assist</strong>
            <small>Trust Infrastructure</small>
          </span>
        </div>

        <div className="app-sidebar-type-chip" aria-label="Account type">
          {accountLabel}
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
                  <span aria-hidden="true" className={`cat-badge ${item.tone} app-nav-badge`}>{item.icon}</span>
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
                  <span aria-hidden="true" className={`cat-badge ${item.tone} app-nav-badge`}>{item.icon}</span>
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
              {isStaff ? "Branch staff" : `${session.user.role} · ${session.user.verificationLevel}`}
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
          <div className="app-main-header-tools">
            {actions ? <div>{actions}</div> : null}
            <NotificationBell accessToken={session.tokens.accessToken} />
          </div>
        </header>
        {children}
      </section>
    </main>
  );
}
