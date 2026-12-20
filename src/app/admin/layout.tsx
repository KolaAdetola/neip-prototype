import AdminNav from "@/components/AdminNav";
import { currentUser } from "@/lib/auth";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <>
      {user && <AdminNav user={{ name: user.name, email: user.email, role: user.role }} />}
      {children}
    </>
  );
}
