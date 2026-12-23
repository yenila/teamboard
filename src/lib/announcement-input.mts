import { isCategory, type AnnouncementInput } from "./announcement-types.mts";

export const limits = { title: 120, content: 2000 };

export function fieldError(field: "title" | "content", raw: string) {
  const value = raw.trim();
  const label = field === "title" ? "title" : "message";
  if (!value) return `Enter a ${label}.`;
  // SQLite length() counts Unicode code points and stops at an embedded NUL.
  if (!value.isWellFormed() || value.includes("\0")) return "Remove invalid characters.";
  if (Array.from(value).length > limits[field]) {
    return `Keep the ${label} to ${limits[field]} characters or fewer.`;
  }
}

export function validateChanges(body: unknown): Partial<AnnouncementInput> | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const changes: Partial<AnnouncementInput> = {};
  for (const [key, raw] of Object.entries(body)) {
    if (key === "category") {
      if (!isCategory(raw)) return null;
      changes.category = raw;
    } else if (key === "title" || key === "content") {
      if (typeof raw !== "string" || fieldError(key, raw)) return null;
      changes[key] = raw.trim();
    } else {
      return null;
    }
  }
  return Object.keys(changes).length ? changes : null;
}

export function validateAnnouncement(body: unknown): AnnouncementInput | null {
  const input = validateChanges(body);
  if (!input?.title || !input.content) return null;
  return { title: input.title, content: input.content, category: input.category ?? "team_update" };
}

export function announcementId(value: string) {
  // Demo records have negative IDs. Reject aliases like 01, 1e2 and -0.
  if (!/^-?[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}
