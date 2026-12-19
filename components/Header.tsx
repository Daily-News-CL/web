import Link from "next/link";
import AccountActions from "@/components/AccountActions";

export default function Header() {
  return (
    <header className="border-b border-ink/10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-6 py-5 sm:px-10">
        <Link
          href="/"
          className="font-serif text-2xl font-semibold tracking-tight"
        >
          Daily News
        </Link>
        <nav
          aria-label="Navegación principal"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-6"
        >
          <Link
            href="/ejemplo"
            className="label-caps hidden text-xs text-ink/70 transition hover:text-rust sm:block"
          >
            Ejemplo
          </Link>
          <AccountActions variant="header" />
        </nav>
      </div>
    </header>
  );
}
