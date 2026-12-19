"use client";

import dynamic from "next/dynamic";

const NigeriaMap = dynamic(() => import("./NigeriaMap"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center rounded-xl bg-wash text-sm text-ink-3" aria-busy="true">
      Loading map…
    </div>
  ),
});

export default NigeriaMap;
