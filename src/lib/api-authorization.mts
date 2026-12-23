import type { Session } from "next-auth";

export function authorizeApiRequest(session: Session | null) {
  if (session?.user) return session.user;
  return Response.json(
    { error: "Unauthenticated" },
    { status: 401, headers: { "Cache-Control": "private, no-store" } },
  );
}
