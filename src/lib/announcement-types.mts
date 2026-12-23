export const categories = ["action_required", "team_update", "event_reminder"] as const;
export type Category = (typeof categories)[number];

export function isCategory(value: unknown): value is Category {
  return categories.some((category) => category === value);
}

export const roleNames = { employee: "Employee", admin: "Admin" };
export type Role = keyof typeof roleNames;

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && Object.hasOwn(roleNames, value);
}

type UserSummary = { id: string; name: string };
export type Viewer = UserSummary & { role: Role };
export type AnnouncementInput = { title: string; content: string; category: Category };
export type Announcement = AnnouncementInput & {
  id: number;
  author: UserSummary;
  createdAt: string;
  updatedAt: string | null;
  lastEditedBy: UserSummary | null;
};

export function canPublish(role: Role) {
  return role === "admin";
}
