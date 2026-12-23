import { validateAnnouncement } from "@/lib/announcement-input.mts";
import { createAnnouncement, listAnnouncements } from "@/lib/announcements.mts";
import { getDatabase } from "@/lib/db";
import { apiPublisher, apiUser, error, headers, invalidFields, readBody } from "./request";

export const runtime = "nodejs";

export async function GET() {
  const actor = await apiUser();
  if (actor instanceof Response) return actor;
  try {
    const announcements = listAnnouncements(getDatabase());
    return Response.json({ announcements }, { headers });
  } catch {
    return error(500, "Unable to load announcements");
  }
}

export async function POST(request: Request) {
  const actor = await apiPublisher(request);
  if (actor instanceof Response) return actor;
  try {
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const input = validateAnnouncement(body);
    if (!input) return invalidFields();

    const announcement = createAnnouncement(getDatabase(), actor.id, input);
    if (announcement === "unauthenticated") return error(401, "Unauthenticated");
    if (announcement === "forbidden") return error(403, "Forbidden");
    return Response.json({ announcement }, { status: 201, headers });
  } catch {
    return error(500, "Unable to create announcement");
  }
}
