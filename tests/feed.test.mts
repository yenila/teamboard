import assert from "node:assert/strict";
import test from "node:test";
import { groupPosts, preferredView, visiblePosts } from "../src/app/announcements/feed.mts";
import { fieldError } from "../src/lib/announcement-input.mts";

const common = {
  category: "team_update" as const, updatedAt: null, lastEditedBy: null,
  author: { id: "1", name: "Maya Chen" },
  createdAt: "2026-01-01T12:00:00.000Z",
};
const latest = { ...common, id: 2, title: "Office hours", content: "Friday\nat noon" };
const first = { ...common, id: 1, title: "Team lunch", content: "Meet at the office" };
const posts = [latest, first];

test("search matches titles and full messages regardless of case or surrounding spaces", () => {
  assert.deepEqual(visiblePosts(posts, "  OFFICE ", false), posts);
  assert.deepEqual(visiblePosts(posts, "AT NOON", false), [latest]);
  assert.deepEqual(visiblePosts(posts, "lunch", false), [first]);
  assert.deepEqual(visiblePosts(posts, "Maya", false), []);
});

test("oldest first reverses the API tie-break order without changing the original feed", () => {
  assert.deepEqual(visiblePosts(posts, "office", true), [first, latest]);
  assert.deepEqual(visiblePosts(posts, "   ", false), [latest, first]);
  assert.deepEqual(visiblePosts([], "", true), []);
});

test("drawer validation identifies the field and counts trimmed Unicode code points", () => {
  for (const [key, label, limit] of [["title", "title", 120], ["content", "message", 2000]] as const) {
    assert.equal(fieldError(key, " \n "), `Enter a ${label}.`);
    const boundary = "📣".repeat(limit);
    assert.equal(fieldError(key, `  ${boundary}  `), undefined);
    assert.match(fieldError(key, boundary + "!") ?? "", new RegExp(`${label}.*${limit}`));
  }
});

test("category and search combine, and board columns preserve displayed order and empty groups", () => {
  const action = { ...first, id: 3, category: "action_required" as const };
  const all = [action, ...posts];
  assert.deepEqual(visiblePosts(all, "office", false, "action_required"), [action]);
  assert.deepEqual(visiblePosts(all, "hours", false, "action_required"), []);
  assert.deepEqual(groupPosts(visiblePosts(all, "", true)), {
    action_required: [action], team_update: [first, latest], event_reminder: [],
  });
});

test("only a supported preference overrides the initial list", () => {
  assert.equal(preferredView("board"), "board");
  for (const value of [null, "", "list", "unknown"]) assert.equal(preferredView(value), "list");
});
