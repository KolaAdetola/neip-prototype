import { shapeMarkup, styleFor } from "@/lib/status";

export default function StatusIcon({ status, size = 14 }: { status: string; size?: number }) {
  const s = styleFor(status);
  return <span aria-hidden className="inline-block align-[-2px]" dangerouslySetInnerHTML={{ __html: shapeMarkup(s.shape, s.color, size) }} />;
}
