"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CircleAlert, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from "lucide-react";
import { useSubmission } from "@/components/use-submission";
import { authenticate, login } from "./actions";

function message(error?: string) {
  if (error === "CredentialsSignin") return "Email or password is incorrect.";
  if (error === "expired") return "Your session expired. Please sign in again.";
  if (error) return "Unable to sign in. Please try again.";
}

export function LoginForm({ initialError }: { initialError?: string }) {
  const [error, setError] = useState(message(initialError));
  const [visible, setVisible] = useState(false);
  const { pending, begin, finish } = useSubmission();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!begin()) return;
    const form = event.currentTarget;
    setError(undefined);
    try {
      const result = await authenticate(new FormData(form));
      if (!result) {
        window.location.replace("/announcements");
        return;
      }
      if (result === "CredentialsSignin") {
        const password = form.querySelector<HTMLInputElement>("#password")!;
        password.value = "";
        password.focus();
        setVisible(false);
      }
      setError(message(result));
    } catch {
      setError("Couldn’t sign in. Check your connection and try again.");
    }
    finish();
  }

  return (
    <div className="w-full max-w-[400px]">
      <h1 className="text-[32px] leading-10 font-bold tracking-tight text-midnight">Welcome back</h1>
      <p className="mt-2 text-slate">Sign in to your workspace.</p>
      <form action={login} onSubmit={submit} className="mt-8 grid gap-5">
        <div>
          <label htmlFor="email" className="text-sm font-semibold">Work email</label>
          <div className="relative mt-2">
            <Mail className="absolute top-3.5 left-3.5 text-slate" size={20} />
            <input className="control h-12 pl-11" id="email" type="email" name="email"
              autoComplete="username" placeholder="you@company.com" maxLength={254} required />
          </div>
        </div>
        <div>
          <label htmlFor="password" className="text-sm font-semibold">Password</label>
          <div className="relative mt-2">
            <LockKeyhole className="absolute top-3.5 left-3.5 text-slate" size={19} />
            <input className="control h-12 px-11" id="password" name="password"
              type={visible ? "text" : "password"} autoComplete="current-password"
              placeholder="Enter your password" required />
            <button type="button" className="icon-button absolute top-0.5 right-0.5 text-slate"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="error-box"><CircleAlert className="shrink-0" size={18} />{error}</p>}
        <button className="button primary mt-1 h-12 text-base" disabled={pending}>
          {pending ? "Signing in…" : <>Sign in <ArrowRight size={18} /></>}
        </button>
      </form>
      <p className="mt-7 flex items-center justify-center gap-2 text-sm text-slate">
        <ShieldCheck size={17} /> Authorised team members only.
      </p>
    </div>
  );
}
