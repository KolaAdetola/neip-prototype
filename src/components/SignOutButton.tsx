"use client";

import { useRouter } from "next/navigation";

export default function SignOutButton() {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await fetch("/api/admin/logout", { method: "POST" });
        router.refresh();
      }}
      className="rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium hover:bg-wash"
    >
      Sign out
    </button>
  );
}
