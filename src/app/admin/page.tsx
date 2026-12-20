import type { Metadata } from "next";
import DatasetHistory from "@/components/DatasetHistory";
import LoginForm from "@/components/LoginForm";
import SetupForm from "@/components/SetupForm";
import UploadWizard from "@/components/UploadWizard";
import { currentUser, sessionConfigured, setupConfigured } from "@/lib/auth";
import { listDatasets } from "@/lib/queries";
import { countUsers } from "@/lib/users";

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-line bg-card p-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-ink-2">{children}</p>
    </div>
  );
}

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!sessionConfigured()) {
    return <Notice title="Admin is not set up">Set the <code>SESSION_SECRET</code> environment variable (32+ characters) on the server to enable sign-in.</Notice>;
  }
  const user = await currentUser();
  if (!user) {
    let accounts: number;
    try {
      accounts = await countUsers();
    } catch {
      return <Notice title="Database update needed">The accounts table is missing. Run <code>npm run db:migrate</code> against this database.</Notice>;
    }
    if (accounts > 0) return <LoginForm />;
    if (!setupConfigured()) {
      return <Notice title="Admin is not set up">No accounts exist yet. Set the <code>ADMIN_PASSWORD</code> environment variable; it is used once, to create the first admin account.</Notice>;
    }
    return <SetupForm />;
  }

  const datasets = await listDatasets();
  return (
    <div className="space-y-10">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Administration</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Datasets</h1>
      </div>

      <section aria-labelledby="up-h" className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          <h2 id="up-h" className="mb-3 text-2xl font-semibold">Upload a dataset</h2>
          <UploadWizard />
        </div>
        <aside className="h-fit rounded-xl border border-line bg-card p-5 text-sm text-ink-2">
          <h3 className="font-display text-lg font-semibold text-ink">File format</h3>
          <p className="mt-2">Upload an <strong>.xlsx</strong> workbook with a <code>State_Indicators</code> sheet and/or a <code>Demo_Project_Records</code> sheet, or a single <strong>.csv</strong> of either kind.</p>
          <p className="mt-3 font-medium text-ink">State sheet columns</p>
          <p className="num mt-1 break-words text-xs leading-relaxed">state, state_code, latitude, longitude, reporting_year, data_status, plus any of: electricity_access_pct, grid_supply_reliability_pct, clean_cooking_access_pct, mini_grid_sites, solar_public_facility_projects, illustrative_average_tariff_ngn_kwh, population_millions (a <code>_synthetic</code> suffix is accepted).</p>
          <p className="mt-3 font-medium text-ink">Project sheet columns</p>
          <p className="num mt-1 break-words text-xs leading-relaxed">project_id, project_name, state, project_type, status, capacity_kw, beneficiaries_estimate, latitude, longitude, commissioning_year, data_status.</p>
          <a href="/templates/neip-sample-dataset.xlsx" className="mt-4 inline-block rounded-md border border-line-strong px-3 py-1.5 font-medium text-ink hover:bg-wash">Download sample workbook</a>
        </aside>
      </section>

      <section aria-labelledby="hist-h">
        <h2 id="hist-h" className="mb-3 text-2xl font-semibold">Upload history</h2>
        <DatasetHistory datasets={datasets} />
      </section>
    </div>
  );
}
