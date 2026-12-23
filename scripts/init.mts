import { openDatabase } from "../src/lib/sqlite.mts";

openDatabase().close();
console.log("TeamBoard database initialized or upgraded. Existing data preserved.");
