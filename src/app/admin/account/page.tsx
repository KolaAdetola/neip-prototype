import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AccountForm from "@/components/AccountForm";
import { currentUser } from "@/lib/auth";
import { ROLE_HELP, ROLE_LABEL } from "@/lib/roles";

export const metadata: Metadata = { title: "My account", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await currentUser();
  if (!user) redirect("/admin");
  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">My account</h1>
      </div>
      <dl className="grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl border border-line bg-card p-5 text-sm">
        <dt className="text-ink-3">Name</dt><dd className="font-medium">{user.name}</dd>
        <dt className="text-ink-3">Email</dt><dd className="break-all">{user.email}</dd>
        <dt className="text-ink-3">Role</dt><dd>{ROLE_LABEL[user.role]} <span className="text-ink-3">· {ROLE_HELP[user.role]}</span></dd>
      </dl>
      <AccountForm />
    </div>
  );
}
