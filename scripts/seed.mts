import { openDatabase } from "../src/lib/sqlite.mts";
import { seedDatabase } from "./demo.mts";

if (process.env.NODE_ENV === "production") {
  throw new Error("Demo accounts are for local development only.");
}

const db = openDatabase();
try {
  await seedDatabase(db);
  console.log("Local demo data seeded.");
} finally {
  db.close();
}
