import type { Metadata } from "next";
import { redirect } from "next/navigation";
import UsersClient from "@/components/UsersClient";
import { currentUser } from "@/lib/auth";
import { listUsers } from "@/lib/users";

export const metadata: Metadata = { title: "Users", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const user = await currentUser();
  if (!user) redirect("/admin");
  if (user.role !== "admin") {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl border border-line bg-card p-6">
        <h1 className="text-2xl font-semibold">Admins only</h1>
        <p className="mt-2 text-sm text-ink-2">Only admins can manage accounts. Ask an admin if you need access changed.</p>
      </div>
    );
  }
  const users = (await listUsers()).map((u) => ({
    ...u,
    createdAt: new Date(u.createdAt).toISOString(),
    lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
    passwordChangedAt: new Date(u.passwordChangedAt).toISOString(),
    disabledAt: u.disabledAt ? new Date(u.disabledAt).toISOString() : null,
  }));
  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Users</h1>
        <p className="mt-2 max-w-2xl text-ink-2">
          Everyone signs in with their own account, so the audit log shows who uploaded, published or revoked each dataset.
          Editors manage datasets; admins also manage accounts.
        </p>
      </div>
      <UsersClient users={users} meId={user.id} />
    </div>
  );
}
