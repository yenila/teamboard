import type { DatabaseSync } from "node:sqlite";
import { hashPassword } from "../src/lib/password.mts";
import { writeTransaction } from "../src/lib/sqlite.mts";

// Public local demo credentials only.
const employees = [
  { name: "Maya Chen", email: "maya@example.test", password: "Demo-Maya-24!", role: "employee" },
  { name: "Sam Rivera", email: "sam@example.test", password: "Demo-Sam-24!", role: "employee" },
  { name: "Alex Morgan", email: "alex@example.test", password: "Demo-Alex-24!", role: "admin" },
];

// Negative IDs keep demo posts separate from automatically numbered posts.
const posts = [
  {
    id: -3,
    category: "event_reminder",
    author: "maya@example.test",
    title: "Quarterly town hall",
    content: "Join us on Thursday at 14:00 UTC for the quarterly update. Add questions to the calendar invite by Wednesday.",
  },
  {
    id: -2,
    category: "team_update",
    author: "sam@example.test",
    title: "Office Wi-Fi maintenance",
    content: "IT will update the office access points on Saturday from 08:00 to 10:00 UTC. Remote access will stay available.",
  },
  {
    id: -1,
    category: "action_required",
    author: "maya@example.test",
    title: "Learning budget reminder",
    content: "Submit course and conference requests through the staff portal by the last Friday of the month for manager approval.",
  },
  {
    id: -4,
    category: "team_update",
    author: "alex@example.test",
    title: "Welcome to our new team members",
    content: "Please join me in welcoming Priya and Jordan to the engineering team this week.",
  },
  {
    id: -5,
    category: "action_required",
    author: "alex@example.test",
    title: "Submit timesheets",
    content: "Please submit this week’s timesheet by Friday at noon so payroll can close on time.",
  },
  {
    id: -6,
    category: "event_reminder",
    author: "sam@example.test",
    title: "Team lunch invitation",
    content: "Join us in the office kitchen on Friday at 12 PM. Please share any dietary requirements by Wednesday.",
  },
];

export async function seedDatabase(db: DatabaseSync) {
  if (process.env.NODE_ENV === "production") throw new Error("Demo data is development only.");
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);
  const insertPost = db.prepare(`
    INSERT INTO announcements (id, title, content, category, author_id)
    VALUES (?, ?, ?, ?, (SELECT id FROM users WHERE email = ?))
    ON CONFLICT(id) DO NOTHING
  `);

  // Finish asynchronous hashing before taking the write lock.
  const hashes: string[] = [];
  for (const user of employees) hashes.push(await hashPassword(user.password));

  writeTransaction(db, () => {
    for (const [i, user] of employees.entries()) {
      insertUser.run(user.name, user.email, hashes[i], user.role);
    }
    for (const post of posts) {
      insertPost.run(post.id, post.title, post.content, post.category, post.author);
    }
  });
}
