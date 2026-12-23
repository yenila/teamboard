"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";

export async function authenticate(form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || typeof password !== "string") return "CredentialsSignin";

  try {
    await signIn("credentials", { email, password, redirect: false, redirectTo: "/announcements" });
    return null;
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return error.type === "CredentialsSignin" ? "CredentialsSignin" : "AuthError";
  }
}

// Keep native form submissions working before hydration and without JavaScript.
export async function login(form: FormData) {
  const error = await authenticate(form);
  redirect(error ? `/login?error=${error}` : "/announcements");
}
