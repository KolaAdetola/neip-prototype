"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/compare", label: "Compare" },
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "Data & methods" },
  { href: "/api-docs", label: "API" },
  { href: "/admin", label: "Admin" },
];

/**
 * Main navigation. Below `lg` the links collapse behind a menu button and open as a panel under the
 * header (the parent must be `relative`); from `lg` up they sit inline.
 */
export default function NavLinks() {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <nav aria-label="Main">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="main-menu"
        className="flex h-11 items-center gap-2 rounded-md border border-line-strong px-3 text-sm font-medium text-ink hover:bg-wash lg:hidden"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
          {open ? (
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          ) : (
            <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          )}
        </svg>
        Menu
      </button>
      <ul
        id="main-menu"
        className={`${open ? "flex" : "hidden"} absolute inset-x-0 top-full z-[1100] flex-col gap-1 border-b border-line bg-paper px-4 py-3 text-base shadow-lg lg:static lg:flex lg:flex-row lg:items-center lg:border-0 lg:bg-transparent lg:p-0 lg:text-sm lg:shadow-none`}
      >
        {LINKS.map((l) => {
          const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`block rounded-md px-3 py-3 font-medium transition-colors lg:py-2 ${
                  active ? "bg-forest-800 text-white" : "text-ink-2 hover:bg-wash hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
