import AdminNav from "@/components/AdminNav";
import { currentUser } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) return children;
  return (
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <AdminNav user={{ name: user.name, email: user.email, role: user.role }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
