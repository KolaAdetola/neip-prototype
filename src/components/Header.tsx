import Link from "next/link";
import NavLinks from "./NavLinks";

export default function Header() {
  return (
    <header className="border-b border-line bg-paper/95 backdrop-blur">
      {/* Subtle national nod: a slim green / white / green rule */}
      <div aria-hidden className="flex h-1">
        <span className="flex-1 bg-forest-700" />
        <span className="flex-1 bg-white" />
        <span className="flex-1 bg-forest-700" />
      </div>
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="group flex items-center gap-3" aria-label="NEIP home">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-forest-800 text-paper">
            <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden>
              <path d="M18.5 5 9 18h6l-1.5 9L23 14h-6z" fill="currentColor" />
            </svg>
          </span>
          <span className="leading-tight">
            <span className="block font-display text-xl font-semibold tracking-tight">NEIP</span>
            <span className="block text-[11px] uppercase tracking-[0.14em] text-ink-3">
              Nigeria Energy Intelligence Platform
            </span>
          </span>
        </Link>
        <NavLinks />
      </div>
    </header>
  );
}
