import type { Announcement, Category } from "../../lib/announcement-types.mts";

export type CategoryFilter = Category | "all";
export type View = "list" | "board";

export function preferredView(value: string | null): View {
  return value === "board" ? "board" : "list";
}

export function visiblePosts(posts: Announcement[], search: string, oldestFirst: boolean, category: CategoryFilter = "all") {
  const term = search.trim().toLowerCase();
  const result = posts.filter((post) =>
    (category === "all" || post.category === category) &&
    (!term || post.title.toLowerCase().includes(term) || post.content.toLowerCase().includes(term))
  );
  if (oldestFirst) result.reverse();
  return result;
}

export function groupPosts(posts: Announcement[]) {
  const groups: Record<Category, Announcement[]> = { action_required: [], team_update: [], event_reminder: [] };
  for (const post of posts) groups[post.category].push(post);
  return groups;
}
