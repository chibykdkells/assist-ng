"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "./lib/session";

export default function RootPage() {
  const { session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "idle") {
      router.replace(session ? "/dashboard" : "/signin");
    }
  }, [session, status, router]);

  return (
    <main className="shell">
      <div style={{ padding: 48, textAlign: "center", color: "var(--on-surface-variant)" }}>Loading…</div>
    </main>
  );
}
