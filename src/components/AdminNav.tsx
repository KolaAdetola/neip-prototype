"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOutButton from "./SignOutButton";
import { ROLE_LABEL, type Role } from "@/lib/roles";

export default function AdminNav({ user }: { user: { name: string; email: string; role: Role } }) {
  const path = usePathname();
  const links = [
    { href: "/admin", label: "Datasets" },
    ...(user.role === "admin" ? [{ href: "/admin/users", label: "Users" }] : []),
    { href: "/admin/account", label: "My account" },
  ];
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
      <nav aria-label="Admin">
        <ul className="flex flex-wrap gap-1 text-sm">
          {links.map((l) => {
            const active = path === l.href;
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-md px-3 py-2 font-medium ${active ? "bg-wash text-ink" : "text-ink-2 hover:bg-wash hover:text-ink"}`}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-ink-2">
          <span className="font-medium text-ink">{user.name}</span> · {ROLE_LABEL[user.role]}
        </span>
        <SignOutButton />
      </div>
    </div>
  );
}
