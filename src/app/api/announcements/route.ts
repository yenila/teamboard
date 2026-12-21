import { auth } from "@/auth";
import { validateAnnouncement } from "@/lib/announcement-input.mts";
import { createAnnouncement, listAnnouncements } from "@/lib/announcements.mts";
import { getDatabase } from "@/lib/db";

export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const maxBodyBytes = 32 * 1024;

function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || !host || (site && site !== "same-origin")) return false;

  if (process.env.AUTH_URL) {
    const trusted = new URL(process.env.AUTH_URL);
    if (process.env.NODE_ENV === "production" && trusted.protocol !== "https:") return false;
    return origin === trusted.origin && host === trusted.host;
  }
  return (
    process.env.NODE_ENV !== "production" &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host) &&
    origin === `http://${host}`
  );
}

async function readInput(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return error(415, "Expected application/json");
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return error(413, "Request body too large");
  }
  if (!request.body) return error(400, "Expected a JSON body");

  // Enforce the byte limit even when a chunked request omits Content-Length.
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBodyBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > maxBodyBytes) {
        await reader.cancel();
        return error(413, "Request body too large");
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
    return validateAnnouncement(JSON.parse(json)) ??
      error(400, "Provide only title (1–120 characters) and content (1–2000 characters)");
  } catch {
    return error(400, "Invalid JSON body");
  } finally {
    reader.releaseLock();
  }
}

export const GET = auth(() => {
  try {
    const announcements = listAnnouncements(getDatabase());
    return Response.json({ announcements }, { headers });
  } catch {
    return error(500, "Unable to load announcements");
  }
});

export const POST = auth(async (request) => {
  try {
    if (!sameOrigin(request)) return error(403, "Forbidden");
    const input = await readInput(request);
    if (input instanceof Response) return input;

    const authorId = request.auth?.user.id;
    const announcement = authorId && createAnnouncement(getDatabase(), authorId, input);
    if (!announcement) return error(401, "Unauthenticated");
    return Response.json({ announcement }, { status: 201, headers });
  } catch {
    return error(500, "Unable to create announcement");
  }
});
