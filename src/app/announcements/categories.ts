import { CalendarDays, ClipboardCheck, Megaphone, type LucideIcon } from "lucide-react";
import type { Category } from "@/lib/announcement-types.mts";

export const categoryInfo = {
  action_required: { label: "Action required", Icon: ClipboardCheck, color: "bg-amber-100 text-amber-900" },
  team_update: { label: "Team updates", Icon: Megaphone, color: "bg-blue-100 text-blue-900" },
  event_reminder: { label: "Events & reminders", Icon: CalendarDays, color: "bg-teal-100 text-teal-900" },
} satisfies Record<Category, { label: string; Icon: LucideIcon; color: string }>;
