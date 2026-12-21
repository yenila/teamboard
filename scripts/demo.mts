import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "../src/lib/password.mts";

// Public local demo credentials only.
const employees = [
  { name: "Maya Chen", email: "maya@example.test", password: "Demo-Maya-24!" },
  { name: "Sam Rivera", email: "sam@example.test", password: "Demo-Sam-24!" },
];

// Negative IDs keep demo posts separate from automatically numbered posts.
const posts = [
  {
    id: -3,
    author: "maya@example.test",
    title: "Quarterly town hall",
    content: "Join us on Thursday at 14:00 UTC for the quarterly update. Add questions to the calendar invite by Wednesday.",
  },
  {
    id: -2,
    author: "sam@example.test",
    title: "Office Wi-Fi maintenance",
    content: "IT will update the office access points on Saturday from 08:00 to 10:00 UTC. Remote access will stay available.",
  },
  {
    id: -1,
    author: "maya@example.test",
    title: "Learning budget reminder",
    content: "Submit course and conference requests through the staff portal by the last Friday of the month for manager approval.",
  },
];

export async function seedDatabase(db: DatabaseSync) {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);
  const insertPost = db.prepare(`
    INSERT INTO announcements (id, title, content, author_id)
    VALUES (?, ?, ?, (SELECT id FROM users WHERE email = ?))
    ON CONFLICT(id) DO NOTHING
  `);

  // Finish asynchronous hashing before taking the write lock.
  const hashes = [];
  for (const user of employees) hashes.push(await hashPassword(user.password));

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const [i, user] of employees.entries()) {
      insertUser.run(user.name, user.email, hashes[i]);
    }
    for (const post of posts) {
      insertPost.run(post.id, post.title, post.content, post.author);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
