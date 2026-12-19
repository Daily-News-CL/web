"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { accountRequest } from "@/lib/account-api";
import { isSignedIn, subscribeToSession } from "@/lib/account-session";

const signedOutOnServer = () => false;

export default function AccountActions({ variant }: { variant: "header" | "hero" }) {
  const signedIn = useSyncExternalStore(
    subscribeToSession,
    isSignedIn,
    signedOutOnServer,
  );
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const pathname = usePathname();
  const router = useRouter();
  const header = variant === "header";
  const primary = header
    ? "label-caps border border-ink px-3 py-2 text-xs transition hover:border-rust hover:text-rust sm:px-4"
    : "bg-rust px-7 py-3.5 text-sm font-medium text-paper transition hover:bg-rust-dim";

  async function logout() {
    setLoggingOut(true);
    setError("");
    try {
      await accountRequest("auth/logout", "POST");
      if (pathname === "/cuenta") router.replace("/ingresar");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "No pudimos cerrar sesión.",
      );
    } finally {
      setLoggingOut(false);
    }
  }

  if (!signedIn) {
    return (
      <>
        {header && (
          <Link
            href="/cuenta"
            className="label-caps text-xs text-ink/70 transition hover:text-rust"
          >
            Mi boletín
          </Link>
        )}
        <Link href="/registro" className={primary}>
          {header ? "Crear cuenta" : "Crear mi boletín"}
        </Link>
      </>
    );
  }

  return (
    <>
      <Link href="/cuenta" className={primary}>
        Ir a mi cuenta
      </Link>
      <button
        type="button"
        className={header
          ? "label-caps text-xs text-ink/70 transition hover:text-rust disabled:opacity-60"
          : "account-link text-sm disabled:opacity-60"}
        disabled={loggingOut}
        onClick={() => void logout()}
      >
        {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
      </button>
      {error && <p className="basis-full text-xs text-rust" role="alert">{error}</p>}
    </>
  );
}
