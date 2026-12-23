"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { CircleCheck, X } from "lucide-react";
import type { Announcement } from "@/lib/announcement-types.mts";
import { preferredView, visiblePosts, type CategoryFilter, type View } from "./feed.mts";
import { FeedFeedback, FeedHeader, FeedToolbar, LoadingSkeleton, WelcomeBanner } from "./feed-components";
import { AnnouncementBoard, AnnouncementList, type PostAction } from "./announcement-views";
import { AnnouncementForm, DeleteAnnouncementDialog } from "./announcement-form";

const preferenceKey = "teamboard.view";
type Notice = { message: string; id?: number };
type DashboardProps = { children: ReactNode; expires: string; publishing: boolean };

export function Dashboard({ children, expires, publishing }: DashboardProps) {
  const [posts, setPosts] = useState<Announcement[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [expired, setExpired] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [oldestFirst, setOldestFirst] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [dialog, setDialog] = useState<PostAction | { type: "create" } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [date, setDate] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLElement | null>(null);

  function expire() {
    setPosts([]);
    setNotice(null);
    setDialog(null);
    setExpired(true);
    window.location.replace("/login?error=expired");
  }

  useEffect(() => {
    const timer = setTimeout(expire, Math.max(0, Date.parse(expires) - Date.now()));
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, [expires]);

  useEffect(() => {
    if (expired) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/announcements", { cache: "no-store", signal: controller.signal });
        if (response.status === 401) return expire();
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!Array.isArray(data.announcements)) throw new Error();
        if (controller.signal.aborted) return;
        setPosts(data.announcements);
        setStatus("ready");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }
    void load();
    // Read browser preferences only after hydration. Storage may be blocked.
    function initializeDisplay() {
      setDate(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }));
      try {
        const saved = preferredView(localStorage.getItem(preferenceKey));
        setView((current) => current ?? saved);
      } catch {
        // The default List view and in-memory selection still work.
      }
    }
    initializeDisplay();
    return () => controller.abort();
  }, [attempt, expired]);

  const activeView = view ?? "list";
  const results = visiblePosts(posts, search, oldestFirst, category);
  const hidden = notice?.id !== undefined && !results.some((post) => post.id === notice.id);

  useEffect(() => {
    if (!notice || hidden) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice, hidden]);

  function selectView(next: View) {
    setView(next);
    try {
      localStorage.setItem(preferenceKey, next);
    } catch {
      // Private browsing may disallow writes.
    }
  }

  function reload() {
    setStatus("loading");
    setAttempt((previous) => previous + 1);
  }

  function clearFilters() {
    setSearch("");
    setCategory("all");
    searchRef.current?.focus();
  }

  function openDialog(action: NonNullable<typeof dialog>, opener: HTMLElement) {
    trigger.current = opener;
    setNotice(null);
    setDialog(action);
  }

  const create = publishing
    ? (event: MouseEvent<HTMLButtonElement>) => openDialog({ type: "create" }, event.currentTarget)
    : undefined;
  const dialogProps = {
    onClose: () => setDialog(null),
    onExpired: expire,
    restoreFocus(event: Event) {
      event.preventDefault();
      // Deletion, filtering or a category change can remove the original button.
      (trigger.current?.isConnected ? trigger.current : searchRef.current)?.focus();
    },
  };

  function saved(post: Announcement) {
    const editing = dialog?.type === "edit";
    setPosts((previous) => editing
      ? previous.map((item) => item.id === post.id ? post : item)
      : [post, ...previous]);
    setDialog(null);
    setNotice({ message: editing ? "Announcement updated." : "Announcement published.", id: post.id });
    if (status !== "ready") reload();
  }

  function deleted(id: number) {
    setPosts((previous) => previous.filter((item) => item.id !== id));
    setDialog(null);
    setNotice({ message: "Announcement deleted." });
  }

  if (expired) return null;
  const viewProps = { posts: results, onAction: publishing ? openDialog : undefined };

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[224px_minmax(0,1fr)]">
      {children}
      <main className="mx-auto w-full max-w-[1200px] min-w-0 p-4 pb-12 md:p-6 lg:px-8">
        <FeedHeader date={date} />
        <WelcomeBanner onCreate={create} />
        <section aria-label="Announcements">
          <FeedToolbar count={status === "ready" || posts.length ? results.length : undefined}
            search={search} searchRef={searchRef} onSearch={setSearch} category={category} onCategory={setCategory}
            oldestFirst={oldestFirst} onSort={setOldestFirst} view={activeView} onView={selectView} />
          {status === "loading" && !posts.length && <LoadingSkeleton view={activeView} />}
          {status === "error" && <FeedFeedback state="error" action={reload} />}
          {status === "ready" && !results.length && (
            <FeedFeedback state={posts.length ? "search" : "empty"} action={posts.length ? clearFilters : create} />
          )}
          {results.length > 0 && (activeView === "list"
            ? <AnnouncementList {...viewProps} />
            : <AnnouncementBoard {...viewProps} category={category} />)}
        </section>
      </main>
      {publishing && dialog && (dialog.type === "delete"
        ? <DeleteAnnouncementDialog {...dialogProps} post={dialog.post} onDeleted={deleted} />
        : <AnnouncementForm {...dialogProps} post={dialog.type === "edit" ? dialog.post : undefined}
            defaultCategory={category === "all" ? "team_update" : category} onSaved={saved} />)}
      <div role="status" className="fixed inset-x-4 bottom-5 z-20 mx-auto w-fit max-w-[calc(100%-2rem)]">
        {notice && (
          <div className="panel flex flex-wrap items-center gap-2 py-2 pr-2 pl-4 text-sm shadow-lg">
            <CircleCheck className="text-success" size={20} />
            <span>{notice.message}</span>
            {hidden && <button className="button text-electric" onClick={clearFilters}>Clear filters</button>}
            <button className="icon-button" aria-label="Dismiss confirmation" onClick={() => setNotice(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
