"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { LoginResponse } from "@assist/shared";
import { login as apiLogin } from "./api";

const STORAGE_KEY = "assist.session.v1";

type SessionContextValue = {
  session: LoginResponse | null;
  status: "idle" | "loading" | "submitting";
  error: string | null;
  signIn: (email: string, password: string) => Promise<LoginResponse | null>;
  signOut: () => void;
};

type SessionContextValueWithHydration = SessionContextValue & { hydrated: boolean };

const SessionContext = createContext<SessionContextValueWithHydration | null>(null);

function loadStoredSession(): LoginResponse | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LoginResponse;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [session, setSession] = useState<LoginResponse | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "submitting">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSession(loadStoredSession());
    setHydrated(true);
  }, []);

  const persist = useCallback((next: LoginResponse | null) => {
    if (typeof window === "undefined") return;
    if (next) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      setStatus("submitting");
      setError(null);
      try {
        const next = await apiLogin(email, password);
        setSession(next);
        persist(next);
        setStatus("idle");
        return next;
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to sign in.");
        setStatus("idle");
        return null;
      }
    },
    [persist]
  );

  const signOut = useCallback(() => {
    setSession(null);
    persist(null);
    router.push("/signin");
  }, [persist, router]);

  const value = useMemo<SessionContextValueWithHydration>(
    () => ({ session, status, error, signIn, signOut, hydrated }),
    [session, status, error, signIn, signOut, hydrated]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside a SessionProvider.");
  }
  return ctx;
}

/**
 * Use inside authenticated pages — redirects to /signin if there is no
 * session yet. Returns the session non-null so consuming code doesn't
 * have to keep guarding it.
 */
export function useRequireSession() {
  const { session, status, hydrated } = useSession();
  const router = useRouter();

  useEffect(() => {
    // Only check auth after hydration is complete to avoid hydration mismatch
    if (hydrated && status === "idle" && !session) {
      router.replace("/signin");
    }
  }, [session, status, hydrated, router]);

  return { session, status, hydrated };
}
