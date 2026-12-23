import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { BrandMark, OrbitalSignal } from "@/components/brand";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in | TeamBoard" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const session = await auth();
  if (session?.user) redirect("/announcements");

  const { error } = await searchParams;
  return (
    <main className="flex min-h-dvh flex-col bg-surface md:grid md:grid-cols-[45%_55%]">
      <div className="flex flex-col bg-linear-to-br from-midnight via-midnight to-azure p-5 md:p-8 lg:p-12">
        <BrandMark />
        <div className="my-auto hidden pb-12 text-center text-white md:block">
          <OrbitalSignal className="mx-auto w-full max-w-[540px]" />
          <p className="mt-5 text-[clamp(1.55rem,3vw,2.75rem)] leading-tight font-bold tracking-tight">
            Better connected.
          </p>
          <p className="mt-3 text-base text-ice lg:text-xl">One home for team updates.</p>
        </div>
      </div>
      <div className="grid flex-1 place-items-center px-5 py-12 sm:px-10">
        <LoginForm initialError={typeof error === "string" ? error : undefined} />
      </div>
    </main>
  );
}
