export function Avatar({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/);
  const initials = parts.slice(0, 2).map((part) => Array.from(part)[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className="inline-grid size-8 shrink-0 place-items-center rounded-full bg-ice text-xs font-semibold text-azure">
      {initials}
    </span>
  );
}
