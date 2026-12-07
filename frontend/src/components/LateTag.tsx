export function LateTag({ label = "Late" }: { label?: string }) {
  return <span className="tag-late">{label}</span>;
}
