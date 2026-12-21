import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { schema } from "./schema.mts";

export function openDatabase(path = process.env.DATABASE_PATH || "data/teamboard.sqlite") {
  let db: DatabaseSync | undefined;
  try {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec(schema);
    return db;
  } catch (cause) {
    db?.close();
    throw new Error("Could not open or initialize the TeamBoard database", { cause });
  }
}
