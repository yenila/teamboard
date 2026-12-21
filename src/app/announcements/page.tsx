import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";

async function logout() {
  "use server";
  await signOut({ redirectTo: "/login" });
}

export default async function AnnouncementsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <main className="mx-auto w-full max-w-xl px-6 py-16">
      <h1 className="text-2xl font-semibold">Announcements</h1>
      <p className="my-4">Signed in as {session.user.name}</p>
      <form action={logout}>
        <button className="rounded border px-4 py-2" type="submit">
          Sign out
        </button>
      </form>
    </main>
  );
}
