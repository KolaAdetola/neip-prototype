import { countSuperseded, findActiveDuplicate, stageUpload } from "@/lib/importer";
import { MAX_UPLOAD_BYTES, parseUpload, type UploadHint } from "@/lib/parse";
import { fail, handleError, ok, requireRole } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** POST multipart: file (.xlsx/.csv), hint (auto|states|projects). Validates and stages; writes nothing visible. */
export async function POST(req: Request) {
  const { denied } = await requireRole(req, "editor");
  if (denied) return denied;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail(400, "Attach a file in the 'file' field.");
    if (file.size > MAX_UPLOAD_BYTES) return fail(413, "The file is larger than 5 MB.");
    const hintRaw = String(form.get("hint") ?? "auto");
    const hint: UploadHint = hintRaw === "states" || hintRaw === "projects" ? hintRaw : "auto";

    const parsed = await parseUpload(Buffer.from(await file.arrayBuffer()), file.name, hint);
    const { uploadId, result } = await stageUpload(parsed);
    const [superseded, duplicateOf] = result.ok
      ? await Promise.all([countSuperseded(result), findActiveDuplicate(parsed.sha256)])
      : [0, null];

    return ok(
      {
        uploadId,
        fileName: parsed.fileName,
        sha256: parsed.sha256,
        sheetsFound: parsed.sheetsFound,
        ok: result.ok,
        truncated: result.truncated,
        summary: result.summary,
        willReplaceValues: superseded,
        duplicateOf,
        issues: result.issues,
        preview: {
          states: result.states.slice(0, 6).map((s) => ({ name: s.name, code: s.code, year: s.year, values: s.values, dataStatus: s.dataStatus })),
          projects: result.projects.slice(0, 6),
        },
      },
      { cache: false },
    );
  } catch (e) {
    return handleError(e);
  }
}
