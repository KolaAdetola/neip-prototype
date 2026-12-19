import type { Metadata } from "next";
import { openapi } from "@/lib/openapi";

export const metadata: Metadata = { title: "API" };

type Param = { name: string; in: string; required?: boolean; description?: string; schema?: { type?: string; enum?: readonly string[]; example?: unknown; default?: unknown } };
type Op = { summary: string; description?: string; tags?: readonly string[]; parameters?: readonly Param[] };

const EXAMPLES: Record<string, string> = {
  "/api/states": "/api/states?indicator=electricity_access_pct",
  "/api/states/{code}": "/api/states/NG-24",
  "/api/compare": "/api/compare?states=NG-24,NG-19&indicators=electricity_access_pct",
  "/api/projects": "/api/projects?status=Operational",
  "/api/locate": "/api/locate?lat=6.45&lng=3.4&radiusKm=80",
  "/api/export": "/api/export?type=states",
  "/api/indicators": "/api/indicators",
  "/api/health": "/api/health",
};

export default function ApiDocs() {
  const paths = Object.entries(openapi.paths) as [string, { get: Op }][];
  return (
    <article className="mx-auto max-w-4xl pb-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">API</p>
      <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Public JSON API</h1>
      <p className="mt-2 text-ink-2">{openapi.info.description}</p>
      <p className="mt-3 text-sm">
        Machine-readable spec: <a className="font-medium text-forest-800 underline underline-offset-2" href="/api/openapi.json">/api/openapi.json</a> (OpenAPI 3.0).
        All endpoints are read-only <code className="rounded bg-wash px-1">GET</code> requests and return <code className="rounded bg-wash px-1">demo</code> and <code className="rounded bg-wash px-1">notice</code> fields so consumers cannot miss the data’s provenance.
      </p>
      <div className="mt-8 space-y-4">
        {paths.map(([path, item]) => {
          const op = item.get;
          const ex = EXAMPLES[path];
          return (
            <section key={path} className="rounded-xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-forest-800 px-2 py-0.5 text-xs font-bold tracking-wide text-white">GET</span>
                <code className="num break-all text-sm font-semibold">{path}</code>
                {op.tags?.map((t) => <span key={t} className="rounded-full bg-wash px-2 py-0.5 text-xs text-ink-3">{t}</span>)}
              </div>
              <p className="mt-2 text-ink-2">{op.summary}</p>
              {op.description && <p className="mt-1 text-sm text-ink-3">{op.description}</p>}
              {op.parameters && op.parameters.length > 0 && (
                <dl className="mt-3 divide-y divide-line rounded-lg border border-line text-sm">
                  {op.parameters.map((p) => (
                    <div key={p.name} className="grid gap-1 px-3 py-2 sm:grid-cols-[10rem_1fr]">
                      <dt><code className="font-semibold">{p.name}</code> <span className="text-xs text-ink-3">{p.in}{p.required ? " · required" : ""}</span></dt>
                      <dd className="text-ink-2">{p.description ?? ""}{p.schema?.enum ? ` One of: ${p.schema.enum.join(", ")}.` : ""}{p.schema?.example !== undefined ? ` Example: ${String(p.schema.example)}.` : ""}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {ex && <p className="mt-3 text-sm"><span className="text-ink-3">Try it: </span><a className="num break-all font-medium text-forest-800 underline underline-offset-2" href={ex}>{ex}</a></p>}
            </section>
          );
        })}
      </div>
    </article>
  );
}
