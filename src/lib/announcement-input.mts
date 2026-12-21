export type AnnouncementInput = { title: string; content: string };

function validText(value: string, limit: number) {
  // SQLite length() counts Unicode code points and stops at an embedded NUL.
  return value.length > 0 && value.isWellFormed() &&
    !value.includes("\0") && Array.from(value).length <= limit;
}

export function validateAnnouncement(body: unknown): AnnouncementInput | null {
  if (
    !body || typeof body !== "object" || Array.isArray(body) ||
    !("title" in body) || !("content" in body) || Object.keys(body).length !== 2 ||
    typeof body.title !== "string" || typeof body.content !== "string"
  ) return null;

  const title = body.title.trim();
  const content = body.content.trim();
  if (!validText(title, 120) || !validText(content, 2000)) return null;
  return { title, content };
}
