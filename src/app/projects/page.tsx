import type { Metadata } from "next";
import ProjectsClient from "@/components/ProjectsClient";
import { getProjects, getStateTable, getYears } from "@/lib/queries";

export const metadata: Metadata = { title: "Projects" };
export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const years = await getYears();
  const [projects, states] = await Promise.all([getProjects(), getStateTable(years[0] ?? new Date().getFullYear())]);
  return (
    <>
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Projects</p>
        <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Demonstration energy projects</h1>
        <p className="mt-2 max-w-2xl text-ink-2">
          Fictional project records used to test mapping, filtering and spatial queries. None of these projects exist.
        </p>
      </div>
      <ProjectsClient projects={projects} states={states} />
    </>
  );
}
