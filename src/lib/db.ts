import "server-only";
import { openDatabase } from "./sqlite.mts";

let connection: ReturnType<typeof openDatabase> | undefined;

export function getDatabase() {
  return (connection ??= openDatabase());
}
