import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import type { AnnouncementInput } from "./announcement-input.mts";

const selectAnnouncement = `
  SELECT a.id, a.title, a.content, a.created_at, a.author_id, u.name AS author_name
  FROM announcements a JOIN users u ON u.id = a.author_id
`;

function toAnnouncement(row: Record<string, SQLOutputValue>) {
  return {
    id: Number(row.id),
    title: String(row.title),
    content: String(row.content),
    author: { id: String(row.author_id), name: String(row.author_name) },
    createdAt: new Date(Number(row.created_at) * 1000).toISOString(),
  };
}

export function listAnnouncements(db: DatabaseSync) {
  return db.prepare(`${selectAnnouncement} ORDER BY a.created_at DESC, a.id DESC`)
    .all().map(toAnnouncement);
}

export function createAnnouncement(db: DatabaseSync, authorId: string, input: AnnouncementInput) {
  // A still-valid JWT may belong to an employee who no longer exists.
  const result = db.prepare(`
    INSERT INTO announcements (title, content, author_id)
    SELECT ?, ?, id FROM users WHERE id = ?
  `).run(input.title, input.content, authorId);
  if (!result.changes) return null;

  const row = db.prepare(`${selectAnnouncement} WHERE a.id = ?`).get(result.lastInsertRowid);
  if (!row) throw new Error("Created announcement unavailable");
  return toAnnouncement(row);
}
