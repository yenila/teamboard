import { useRef } from "react";
import { Clock3, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { Avatar } from "@/components/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { categories, type Announcement } from "@/lib/announcement-types.mts";
import { categoryInfo } from "./categories";
import { groupPosts, type CategoryFilter } from "./feed.mts";

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export type PostAction = { type: "edit" | "delete"; post: Announcement };
type OpenAction = (action: PostAction, trigger: HTMLButtonElement) => void;
type ViewProps = { posts: Announcement[]; onAction?: OpenAction };

function AnnouncementActions({ post, onAction }: { post: Announcement; onAction: OpenAction }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);

  function select(type: PostAction["type"]) {
    if (!trigger.current) return;
    openingDialog.current = true;
    onAction({ type, post }, trigger.current);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button ref={trigger} aria-label={`Actions for ${post.title}`}
          className="icon-button absolute top-1 right-1 text-midnight data-[state=open]:bg-ice">
          <Ellipsis size={22} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent onCloseAutoFocus={(event) => {
        // Let the newly opened dialog take focus instead of racing the menu trigger.
        if (openingDialog.current) event.preventDefault();
        openingDialog.current = false;
      }}>
        <DropdownMenuItem onSelect={() => select("edit")}><Pencil size={16} /> Edit announcement</DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={() => select("delete")}><Trash2 size={16} /> Delete announcement</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AnnouncementCard({ post, onAction, board = false }: Omit<ViewProps, "posts"> & {
  post: Announcement; board?: boolean;
}) {
  const { Icon, color, label } = categoryInfo[post.category];
  const Heading = board ? "h4" : "h3";

  return (
    <article className={`panel relative flex min-w-0 flex-col wrap-anywhere ${board ? "p-4" : "px-4 py-3"}`}>
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${onAction ? "pr-8" : ""}`}>
        <Heading className={`leading-6 font-bold tracking-tight text-midnight ${board ? "text-[17px]" : "text-lg"}`}>
          {post.title}
        </Heading>
        {!board && (
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
            <Icon size={15} /> {label}
          </span>
        )}
      </div>
      {onAction && <AnnouncementActions post={post} onAction={onAction} />}
      <p className={`flex-1 text-[15px] leading-[1.5] whitespace-pre-wrap ${board ? "mt-2" : "mt-1"}`}>{post.content}</p>
      <footer className={`flex flex-wrap items-center gap-y-2 text-[13px] ${board ? "mt-5 justify-between gap-x-2" : "mt-2 gap-x-6"}`}>
        <span className="flex min-w-0 items-center gap-2 font-semibold"><Avatar name={post.author.name} />{post.author.name}</span>
        <time dateTime={post.createdAt} className="flex items-center gap-1.5 text-slate">
          <Clock3 size={14} />{timestamp.format(new Date(post.createdAt))}
        </time>
        {post.updatedAt && post.lastEditedBy && (
          <span className="text-xs text-slate">
            Edited by {post.lastEditedBy.name} · <time dateTime={post.updatedAt}>{timestamp.format(new Date(post.updatedAt))}</time>
          </span>
        )}
      </footer>
    </article>
  );
}

export function AnnouncementList({ posts, ...props }: ViewProps) {
  return (
    <div className="grid gap-2.5">
      {posts.map((post) => <AnnouncementCard key={post.id} post={post} {...props} />)}
    </div>
  );
}

export function AnnouncementBoard({ posts, category, ...props }: ViewProps & { category: CategoryFilter }) {
  const groups = groupPosts(posts);
  const columns = category === "all" ? categories : [category];
  return (
    <div className={category === "all" ? "grid grid-cols-1 gap-3 md:grid-cols-3" : "grid grid-cols-1"}>
      {columns.map((key) => {
        const { Icon, color, label } = categoryInfo[key];
        const items = groups[key];
        return (
          <section key={key} aria-label={label} className="min-w-0 rounded-2xl bg-ice p-3 md:p-2 xl:p-3">
            <h3 className="mb-3 flex items-center gap-2 text-lg leading-tight font-bold tracking-tight text-midnight md:max-xl:text-base">
              <span className={`inline-grid size-10 shrink-0 place-items-center rounded-xl ${color}`}><Icon size={23} /></span>
              {label}
              <span className="rounded-full bg-blue-100 px-2.5 py-1 text-sm font-semibold text-azure">{items.length}</span>
            </h3>
            <div className="grid gap-3">
              {items.map((post) => <AnnouncementCard key={post.id} post={post} board {...props} />)}
              {!items.length && (
                <p className="rounded-xl border border-dashed border-slate/40 p-5 text-center text-sm text-slate">
                  No posts in {label.toLowerCase()}.
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
