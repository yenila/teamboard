import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import { canPublish, isRole, isCategory, type Announcement, type AnnouncementInput } from "./announcement-types.mts";
import { writeTransaction } from "./sqlite.mts";

const selectAnnouncement = `
  SELECT a.id, a.title, a.content, a.category, a.created_at, a.updated_at,
         a.author_id, u.name AS author_name, a.last_edited_by, editor.name AS editor_name
  FROM announcements a
  JOIN users u ON u.id = a.author_id
  LEFT JOIN users editor ON editor.id = a.last_edited_by
`;

function toAnnouncement(row: Record<string, SQLOutputValue>): Announcement {
  if (!isCategory(row.category)) throw new Error("Invalid stored category");
  return {
    id: Number(row.id),
    title: String(row.title),
    content: String(row.content),
    category: row.category,
    author: { id: String(row.author_id), name: String(row.author_name) },
    createdAt: new Date(Number(row.created_at) * 1000).toISOString(),
    updatedAt: row.updated_at === null ? null : new Date(Number(row.updated_at) * 1000).toISOString(),
    lastEditedBy: row.last_edited_by === null ? null : {
      id: String(row.last_edited_by), name: String(row.editor_name),
    },
  };
}

export function listAnnouncements(db: DatabaseSync) {
  return db.prepare(`${selectAnnouncement} ORDER BY a.created_at DESC, a.id DESC`)
    .all().map(toAnnouncement);
}

function savedAnnouncement(db: DatabaseSync, id: number | bigint) {
  const row = db.prepare(`${selectAnnouncement} WHERE a.id = ?`).get(id);
  if (!row) throw new Error("Saved announcement unavailable");
  return toAnnouncement(row);
}

// The request body can take time to arrive. Recheck privileges under the write
// lock so a demotion between authentication and the actual write takes effect.
function writeAsAdmin<T>(db: DatabaseSync, actorId: string, write: () => T): T | "unauthenticated" | "forbidden" {
  return writeTransaction(db, () => {
    const actor = db.prepare("SELECT role FROM users WHERE id = ?").get(actorId);
    if (!actor) return "unauthenticated";
    if (!isRole(actor.role) || !canPublish(actor.role)) return "forbidden";
    return write();
  });
}

export function createAnnouncement(db: DatabaseSync, actorId: string, input: AnnouncementInput) {
  return writeAsAdmin(db, actorId, () => {
    const result = db.prepare(`
      INSERT INTO announcements (title, content, category, author_id) VALUES (?, ?, ?, ?)
    `).run(input.title, input.content, input.category, actorId);
    return savedAnnouncement(db, result.lastInsertRowid);
  });
}

export type Mutation = { type: "delete" } | { type: "update"; changes: Partial<AnnouncementInput> };

export function changeAnnouncement(db: DatabaseSync, actorId: string, id: number, mutation: Mutation) {
  return writeAsAdmin<Announcement | "missing" | "deleted">(db, actorId, () => {
    if (mutation.type === "delete") {
      const result = db.prepare("DELETE FROM announcements WHERE id = ?").run(id);
      return result.changes ? "deleted" : "missing";
    }
    const { title, content, category } = mutation.changes;
    const result = db.prepare(`
      UPDATE announcements
      SET title = coalesce(?, title), content = coalesce(?, content), category = coalesce(?, category),
          updated_at = unixepoch(), last_edited_by = ?
      WHERE id = ?
    `).run(title ?? null, content ?? null, category ?? null, actorId, id);
    return result.changes ? savedAnnouncement(db, id) : "missing";
  });
}
