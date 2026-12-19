import Link from "next/link";
import { DEMO_NOTICE, DEMO_NOTICE_LONG } from "@/lib/constants";
import { isDemoData } from "@/lib/api";

/** Always-visible provenance notice. Shown whenever an active dataset is synthetic. */
export default async function DemoBanner() {
  let demo = true;
  try {
    demo = await isDemoData();
  } catch {
    /* if the database is unreachable, fail safe: keep the notice */
  }
  if (!demo) return null;
  return (
    <div role="note" className="border-b border-amber-line bg-amber-wash text-amber-ink">
      <div className="mx-auto flex max-w-7xl items-start gap-2.5 px-4 py-2 text-[13px] leading-snug">
        <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0" aria-hidden fill="currentColor">
          <path d="M10 2 1 18h18L10 2zm0 5.5c.5 0 .9.4.9.9v4c0 .5-.4.9-.9.9s-.9-.4-.9-.9v-4c0-.5.4-.9.9-.9zm0 8.2a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2z" />
        </svg>
        <p>
          <strong className="font-semibold">{DEMO_NOTICE}.</strong>{" "}
          <span className="hidden sm:inline">{DEMO_NOTICE_LONG} </span>
          <Link href="/about" className="font-medium underline underline-offset-2">
            About this data
          </Link>
        </p>
      </div>
    </div>
  );
}
