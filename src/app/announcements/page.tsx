import { redirect } from "next/navigation";
import { Megaphone } from "lucide-react";
import { auth, signOut } from "@/auth";
import { Avatar } from "@/components/avatar";
import { BrandMark } from "@/components/brand";
import { canPublish, roleNames, type Viewer } from "@/lib/announcement-types.mts";
import { SignOutForm } from "./sign-out-form";
import { Dashboard } from "./dashboard";

export const metadata = { title: "Announcements | TeamBoard" };

async function endSession() {
  "use server";
  await signOut({ redirect: false });
}

async function logout() {
  "use server";
  await endSession();
  redirect("/login");
}

function AppShell({ name, role }: Viewer) {
  return (
    <header className="navy sticky top-0 z-10 flex items-center justify-between gap-2 bg-midnight px-4 py-3 text-white sm:px-6 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:px-4 lg:py-6">
      <div className="flex lg:px-2"><BrandMark /></div>
      <nav aria-label="Workspace" className="mt-10 hidden lg:block">
        <a className="button w-full justify-start bg-electric px-3" href="/announcements" aria-current="page">
          <Megaphone size={18} /> Announcements
        </a>
      </nav>
      <div className="flex min-w-0 items-center gap-3 lg:mt-auto lg:flex-col lg:items-stretch lg:border-t lg:border-white/15 lg:pt-5">
        <div className="hidden min-w-0 items-center gap-2.5 text-sm font-medium min-[375px]:flex lg:px-2">
          <Avatar name={name} />
          <div className="min-w-0 max-sm:sr-only">
            <p className="truncate font-semibold" title={name}>{name}</p>
            <p className="mt-0.5 text-xs text-ice">{roleNames[role]}</p>
          </div>
        </div>
        <SignOutForm action={logout} endSession={endSession} />
      </div>
    </header>
  );
}

export default async function AnnouncementsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <Dashboard publishing={canPublish(session.user.role)} expires={session.expires}>
      <AppShell {...session.user} />
    </Dashboard>
  );
}
