import {
  ArrowDownUp, CalendarDays, ChevronDown, CircleAlert, Columns3, List, Megaphone,
  Plus, Search, SearchX, X,
} from "lucide-react";
import type { MouseEventHandler, RefObject } from "react";
import { OrbitalSignal } from "@/components/brand";
import { categories, isCategory } from "@/lib/announcement-types.mts";
import { categoryInfo } from "./categories";
import type { CategoryFilter, View } from "./feed.mts";

export function WelcomeBanner({ onCreate }: { onCreate?: MouseEventHandler<HTMLButtonElement> }) {
  return (
    <section className="navy relative isolate flex flex-col items-start justify-center overflow-hidden md:min-h-[148px] rounded-2xl bg-linear-to-r from-midnight to-azure p-5 text-white sm:px-8 sm:py-5">
      <OrbitalSignal className="absolute top-1/2 right-[3%] -z-10 hidden w-[42%] max-w-[320px] -translate-y-1/2 md:block" />
      <h1 className="text-[26px] leading-tight font-bold tracking-tight sm:text-[32px]">
        Your team, <span className="text-sky">in sync.</span>
      </h1>
      <p className="mt-1 text-[15px] text-ice">Stay informed with the latest updates.</p>
      {onCreate && (
        <button className="button primary mt-4 w-full md:w-auto" onClick={onCreate} aria-haspopup="dialog">
          <Plus size={19} /> New announcement
        </button>
      )}
    </section>
  );
}

export function FeedHeader({ date }: { date: string }) {
  return (
    <div className="mb-5 hidden items-center justify-between text-sm text-slate lg:flex">
      <p>Workspace <span className="mx-2" aria-hidden="true">/</span> <strong className="font-medium text-ink">Announcements</strong></p>
      <span className="flex items-center gap-2"><CalendarDays size={16} />{date}</span>
    </div>
  );
}

type ToolbarProps = {
  count?: number;
  search: string;
  searchRef: RefObject<HTMLInputElement | null>;
  onSearch: (value: string) => void;
  category: CategoryFilter;
  onCategory: (category: CategoryFilter) => void;
  oldestFirst: boolean;
  onSort: (oldest: boolean) => void;
  view: View;
  onView: (view: View) => void;
};

function ViewToggle({ view, onView }: Pick<ToolbarProps, "view" | "onView">) {
  return (
    <div role="group" aria-label="Announcement view" className="flex shrink-0 rounded-lg border border-slate/70 bg-surface p-px">
      {(["list", "board"] as const).map((option) => {
        const Icon = option === "list" ? List : Columns3;
        return (
          <button key={option} aria-pressed={view === option} onClick={() => onView(option)}
            className="button min-h-11 flex-1 rounded-md px-3 py-1 font-medium hover:bg-snow aria-pressed:bg-blue-100 aria-pressed:font-semibold aria-pressed:text-azure">
            <Icon size={17} /> {option === "list" ? "List" : "Board"}
          </button>
        );
      })}
    </div>
  );
}

export function FeedToolbar(props: ToolbarProps) {
  const { count, search, searchRef, onSearch, oldestFirst, onSort, category, onCategory } = props;
  return (
    <div className="my-4 flex flex-wrap items-center justify-between gap-3 min-[1380px]:flex-nowrap">
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 className="text-xl font-bold tracking-tight sm:text-[22px]">Announcements</h2>
        <span role="status" className="rounded-full bg-blue-100/80 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-azure empty:hidden">
          {count !== undefined && `${count} ${count === 1 ? "announcement" : "announcements"}`}
        </span>
      </div>
      <div className="grid w-full min-w-0 gap-2 sm:grid-cols-2 md:flex md:flex-wrap min-[1380px]:w-auto">
        <div className="relative min-w-0 sm:col-span-2 md:flex-1 min-[1380px]:w-60 min-[1380px]:flex-none">
          <Search size={17} className="pointer-events-none absolute top-4 left-3 text-slate" />
          <label className="sr-only" htmlFor="search">Search announcements</label>
          <input ref={searchRef} className="control h-12 pr-11 pl-9 placeholder-shown:pr-2" id="search" value={search}
            placeholder="Search announcements" onChange={(event) => onSearch(event.target.value)} />
          {search && <button aria-label="Clear search" className="icon-button absolute top-0.5 right-0.5 text-slate"
            onClick={() => { onSearch(""); searchRef.current?.focus(); }}><X size={16} /></button>}
        </div>
        <div className="relative">
          <label className="sr-only" htmlFor="filter">Filter by category</label>
          <select id="filter" className="control h-12 appearance-none pr-8 font-medium" value={category}
            onChange={(event) => onCategory(isCategory(event.target.value) ? event.target.value : "all")}>
            <option value="all">All categories</option>
            {categories.map((key) => <option key={key} value={key}>{categoryInfo[key].label}</option>)}
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute top-4 right-3 text-slate" />
        </div>
        <div className="relative">
          <ArrowDownUp size={16} className="pointer-events-none absolute top-4 left-3 text-slate" />
          <label className="sr-only" htmlFor="sort">Sort announcements</label>
          <select id="sort" className="control h-12 appearance-none pr-8 pl-9 font-medium"
            value={oldestFirst ? "oldest" : "newest"} onChange={(event) => onSort(event.target.value === "oldest")}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <ChevronDown size={16} className="pointer-events-none absolute top-4 right-3 text-slate" />
        </div>
        <div className="sm:col-span-2">
          <ViewToggle view={props.view} onView={props.onView} />
        </div>
      </div>
    </div>
  );
}

export function LoadingSkeleton({ view }: { view: View }) {
  return (
    <div role="status" className={view === "board" ? "grid gap-3 md:grid-cols-3" : "grid gap-3"}>
      <span className="sr-only">Loading announcements…</span>
      {[1, 2, 3].map((id) => (
        <div key={id} className="panel animate-pulse p-5" aria-hidden="true">
          <div className="h-6 w-1/3 rounded bg-ice" />
          <div className="mt-3 h-4 w-5/6 rounded bg-ice" />
          <div className="mt-5 h-7 w-1/2 rounded bg-ice" />
        </div>
      ))}
    </div>
  );
}

const states = {
  error: [CircleAlert, "Couldn’t load announcements.", "Retry"],
  empty: [Megaphone, "No announcements yet.", "New announcement"],
  search: [SearchX, "No matching announcements.", "Clear filters"],
} as const;

export function FeedFeedback({ state, action }: { state: keyof typeof states; action?: MouseEventHandler<HTMLButtonElement> }) {
  const [Icon, message, label] = states[state];
  return (
    <div className="panel mb-4 grid justify-items-center gap-4 px-4 py-10 text-center">
      <Icon size={30} className={state === "error" ? "text-error" : "text-electric"} />
      <p role="status" className="font-semibold">{message}</p>
      {action
        ? <button className="button secondary" onClick={action}>{label}</button>
        : <p className="text-sm text-slate">Official updates will appear here when published.</p>}
    </div>
  );
}
