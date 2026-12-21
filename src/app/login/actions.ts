"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";

export async function login(form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string") {
    redirect("/login?error=CredentialsSignin");
  }

  try {
    await signIn("credentials", { email, password, redirectTo: "/announcements" });
  } catch (error) {
    // Next.js also uses a thrown redirect for successful sign-in.
    if (!(error instanceof AuthError)) throw error;
    redirect(error.type === "CredentialsSignin"
      ? "/login?error=CredentialsSignin"
      : "/login?error=AuthError");
  }
}
