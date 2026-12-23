import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { initializeSchema } from "./schema.mts";

// Keep the lock from the first permission read through the final write.
export function writeTransaction<T>(db: DatabaseSync, operation: (db: DatabaseSync) => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = operation(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function openDatabase(path = process.env.DATABASE_PATH || "data/teamboard.sqlite") {
  let db: DatabaseSync | undefined;
  try {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    db.exec("PRAGMA busy_timeout = 5000");
    writeTransaction(db, initializeSchema);
    return db;
  } catch (cause) {
    db?.close();
    throw new Error("Could not open or initialize the TeamBoard database", { cause });
  }
}
