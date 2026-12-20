"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOutButton from "./SignOutButton";
import { ROLE_LABEL, type Role } from "@/lib/roles";

const ICONS = {
  datasets: "M4 5c0-1.1 2.7-2 6-2s6 .9 6 2-2.7 2-6 2-6-.9-6-2zm0 0v10c0 1.1 2.7 2 6 2s6-.9 6-2V5M4 10c0 1.1 2.7 2 6 2s6-.9 6-2",
  users: "M7.5 9a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM2.5 16c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5M13 4.2a2.5 2.5 0 010 4.6M14.5 11.7c1.8.5 3 1.9 3 4.3",
  account: "M10 9.5a3 3 0 100-6 3 3 0 000 6zM4 17c0-3.3 2.7-5 6-5s6 1.7 6 5",
};

/**
 * Admin navigation. From `lg` up it is a sticky sidebar beside the page; below that it sits above the
 * page as a compact bar, with the links in one row.
 */
export default function AdminNav({ user }: { user: { name: string; email: string; role: Role } }) {
  const path = usePathname();
  const links = [
    { href: "/admin", label: "Datasets", icon: ICONS.datasets },
    ...(user.role === "admin" ? [{ href: "/admin/users", label: "Users", icon: ICONS.users }] : []),
    { href: "/admin/account", label: "My account", icon: ICONS.account },
  ];
  return (
    <aside className="mb-8 rounded-xl border border-line bg-card p-3 lg:sticky lg:top-6 lg:mb-0 lg:flex lg:flex-col lg:self-start lg:p-4">
      <div className="flex items-center justify-between gap-3 px-1 lg:block lg:border-b lg:border-line lg:px-2 lg:pb-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{user.name}</p>
          <p className="truncate text-xs text-ink-3">
            {ROLE_LABEL[user.role]}
            <span className="hidden lg:inline"> · {user.email}</span>
          </p>
        </div>
        <div className="shrink-0 lg:hidden">
          <SignOutButton />
        </div>
      </div>

      <nav aria-label="Admin" className="mt-3 border-t border-line pt-3 lg:mt-4 lg:border-0 lg:pt-0">
        <ul className="flex gap-1 text-sm lg:flex-col">
          {links.map((l) => {
            const active = path === l.href;
            return (
              <li key={l.href} className="min-w-0 flex-1 lg:flex-none">
                <Link
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center justify-center gap-2.5 whitespace-nowrap rounded-md px-2 py-2.5 font-medium transition-colors sm:px-3 lg:justify-start ${
                    active ? "bg-forest-800 text-white" : "text-ink-2 hover:bg-wash hover:text-ink"
                  }`}
                >
                  <svg viewBox="0 0 20 20" className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden>
                    <path d={l.icon} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-6 hidden border-t border-line px-2 pt-4 lg:block">
        <SignOutButton />
      </div>
    </aside>
  );
}
