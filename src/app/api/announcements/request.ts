import "server-only";
import { canPublish } from "@/lib/announcement-types.mts";
import { auth } from "@/auth";
import { authorizeApiRequest } from "@/lib/api-authorization.mts";

// auth(handler) forwards refreshed cookies. A late response could undo sign-out.
export async function apiUser() {
  return authorizeApiRequest(await auth());
}

export const headers = { "Cache-Control": "private, no-store" };
const maxBodyBytes = 32 * 1024;

export function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers });
}

export async function apiPublisher(request: Request) {
  const actor = await apiUser();
  if (actor instanceof Response) return actor;
  if (!canPublish(actor.role) || !sameOrigin(request)) return error(403, "Forbidden");
  return actor;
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

export async function readBody(request: Request): Promise<unknown> {
  const deleting = request.method === "DELETE";
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!deleting && type !== "application/json") return error(415, "Expected application/json");
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return error(413, "Request body too large");
  }
  if (!request.body) return deleting ? null : error(400, "Expected a JSON body");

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
    // Next can expose an empty stream even for a bodyless DELETE.
    if (deleting) return size === 0 ? null : error(400, "DELETE does not accept a body");
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return error(400, "Invalid JSON body");
  } finally {
    reader.releaseLock();
  }
}

export function invalidFields() {
  return error(400, "Check the title (1–120 characters), content (1–2000 characters) and category.");
}
