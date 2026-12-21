import type { Session } from "next-auth";

// Auth.js runs this callback before invoking a route handler wrapped in auth().
export function authorizeApiRequest({ auth }: { auth: Session | null }) {
  if (auth?.user) return true;
  return Response.json(
    { error: "Unauthenticated" },
    { status: 401, headers: { "Cache-Control": "private, no-store" } },
  );
}
