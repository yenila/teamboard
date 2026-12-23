import { announcementId, validateChanges } from "@/lib/announcement-input.mts";
import { changeAnnouncement, type Mutation } from "@/lib/announcements.mts";
import { getDatabase } from "@/lib/db";
import { apiPublisher, error, headers, invalidFields, readBody } from "../request";

export const runtime = "nodejs";

async function mutate(request: Request, context: RouteContext<"/api/announcements/[id]">) {
  const actor = await apiPublisher(request);
  if (actor instanceof Response) return actor;
  try {
    const id = announcementId((await context.params).id);
    if (id === null) return error(400, "Invalid announcement ID");

    const body = await readBody(request);
    if (body instanceof Response) return body;
    let mutation: Mutation;
    if (request.method === "DELETE") {
      mutation = { type: "delete" };
    } else {
      const changes = validateChanges(body);
      if (!changes) return invalidFields();
      mutation = { type: "update", changes };
    }

    const result = changeAnnouncement(getDatabase(), actor.id, id, mutation);
    if (result === "unauthenticated") return error(401, "Unauthenticated");
    if (result === "forbidden") return error(403, "Forbidden");
    if (result === "missing") return error(404, "Announcement not found");
    return Response.json(result === "deleted" ? { id } : { announcement: result }, { headers });
  } catch {
    return error(500, "Unable to change announcement");
  }
}

export { mutate as PATCH, mutate as DELETE };
