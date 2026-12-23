"use client";

import { useState, type FormEvent } from "react";
import { LoaderCircle, LogOut } from "lucide-react";
import { useSubmission } from "@/components/use-submission";

type Props = { action: () => Promise<void>; endSession: () => Promise<void> };

export function SignOutForm({ action, endSession }: Props) {
  const { pending, begin, finish } = useSubmission();
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!begin()) return;
    setFailed(false);
    try {
      await endSession();
      window.location.replace("/login");
    } catch {
      finish();
      setFailed(true);
    }
  }

  return (
    <form action={action} onSubmit={submit}>
      <button className="button w-full justify-start px-2 text-ice hover:bg-white/10 lg:px-3" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" size={18} /> : <LogOut size={18} />}
        <span className="whitespace-nowrap">{pending ? "Signing out…" : "Sign out"}</span>
      </button>
      {failed && (
        <p role="alert" className="mt-2 rounded-lg bg-white p-3 text-sm text-error max-lg:absolute max-lg:inset-x-3 max-lg:top-full max-lg:shadow-lg">
          Couldn’t confirm sign-out. Check your connection and try again.
        </p>
      )}
    </form>
  );
}
