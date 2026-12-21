import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { login } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await auth();
  if (session?.user) redirect("/announcements");

  const { error } = await searchParams;
  return (
    <main className="mx-auto w-full max-w-sm px-6 py-16">
      <h1 className="text-2xl font-semibold">Sign in to TeamBoard</h1>
      <form action={login} className="mt-6 grid gap-4">
        <label className="grid gap-1">
          Email
          <input
            className="rounded border p-2"
            type="email"
            name="email"
            autoComplete="username"
            maxLength={254}
            required
          />
        </label>
        <label className="grid gap-1">
          Password
          <input
            className="rounded border p-2"
            type="password"
            name="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700 dark:text-red-400">
            {error === "CredentialsSignin"
              ? "Invalid email or password."
              : "Unable to sign in. Please try again."}
          </p>
        )}
        <button className="rounded bg-foreground p-2 text-background" type="submit">
          Sign in
        </button>
      </form>
    </main>
  );
}
