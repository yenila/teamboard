import { useRef, useState, type FormEvent } from "react";
import { CircleAlert, Send, Trash2, X } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useSubmission } from "@/components/use-submission";
import { fieldError, limits } from "@/lib/announcement-input.mts";
import { categories, isCategory, type Announcement, type Category } from "@/lib/announcement-types.mts";
import { categoryInfo } from "./categories";

type DialogProps = {
  onClose: () => void;
  onExpired: () => void;
  restoreFocus: (event: Event) => void;
};

function failure(status: number) {
  if (status === 403) return "You don’t have permission to make this change. Refresh to check your access.";
  if (status === 404) return "This announcement no longer exists. Refresh to update the feed.";
  return "Couldn’t save your changes. Please try again.";
}

type FormProps = DialogProps & {
  post?: Announcement;
  defaultCategory: Category;
  onSaved: (saved: Announcement) => void;
};

export function AnnouncementForm({ post, defaultCategory, onClose, onExpired, restoreFocus, onSaved }: FormProps) {
  const titleField = useRef<HTMLInputElement>(null);
  const messageField = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(post?.title ?? "");
  const [category, setCategory] = useState(post?.category ?? defaultCategory);
  const [content, setContent] = useState(post?.content ?? "");
  const [confirm, setConfirm] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const { pending, begin, finish } = useSubmission();

  const dirty = title !== (post?.title ?? "") || content !== (post?.content ?? "") ||
    category !== (post?.category ?? defaultCategory);
  const titleError = fieldError("title", title);
  const contentError = fieldError("content", content);
  const showTitleError = (submitted || !!title.trim()) && titleError;
  const showContentError = (submitted || !!content.trim()) && contentError;

  function cancel() {
    if (pending) return;
    if (dirty) setConfirm(true);
    else onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (titleError || contentError) {
      (titleError ? titleField : messageField).current?.focus();
      return;
    }
    if (!begin()) return;
    setError("");
    try {
      const response = await fetch(post ? `/api/announcements/${post.id}` : "/api/announcements", {
        method: post ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), content: content.trim(), category }),
      });
      if (response.status === 401) return onExpired();
      if (!response.ok) {
        setError(failure(response.status));
        return;
      }
      const { announcement } = await response.json();
      if (!announcement || (post && announcement.id !== post.id)) throw new Error();
      onSaved(announcement);
    } catch {
      setError("Couldn’t save your announcement. Check your connection and try again.");
    } finally {
      finish();
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) cancel(); }}>
      <SheetContent onCloseAutoFocus={restoreFocus}
        onOpenAutoFocus={(event) => { event.preventDefault(); titleField.current?.focus(); }}>
        <header className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-6">
          <SheetTitle className="text-xl font-semibold tracking-tight">
            {post ? "Edit announcement" : "Create announcement"}
          </SheetTitle>
          <button aria-label="Close" className="icon-button" disabled={pending} onClick={cancel}><X size={20} /></button>
        </header>
        <SheetDescription className="sr-only">All fields are required. Announcements are visible to the entire team.</SheetDescription>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:space-y-5 sm:p-6">
            <div>
              <label className="text-sm font-semibold" htmlFor="title">Title</label>
              <input ref={titleField} className="control mt-2" id="title" placeholder="Enter a concise title" required
                value={title} readOnly={pending} onChange={(event) => setTitle(event.target.value)}
                aria-invalid={!!showTitleError} aria-describedby="title-info" />
              <FieldInfo id="title-info" value={title} limit={limits.title} error={showTitleError} />
            </div>
            <div>
              <label className="text-sm font-semibold" htmlFor="category">Category</label>
              <select id="category" className="control mt-2" required value={category} disabled={pending}
                onChange={(event) => { if (isCategory(event.target.value)) setCategory(event.target.value); }}>
                {categories.map((key) => <option key={key} value={key}>{categoryInfo[key].label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-semibold" htmlFor="content">Message</label>
              <textarea ref={messageField} id="content" className="control mt-2 block min-h-28 resize-y max-sm:h-[clamp(7rem,calc(100dvh-490px),16rem)]" rows={10}
                required placeholder="Write your announcement…" value={content} readOnly={pending}
                onChange={(event) => setContent(event.target.value)}
                aria-invalid={!!showContentError} aria-describedby="content-info" />
              <FieldInfo id="content-info" value={content} limit={limits.content} error={showContentError} />
            </div>
          </div>
          {error && <p role="alert" className="error-box m-4"><CircleAlert className="shrink-0" size={18} />{error}</p>}
          <footer className="flex flex-wrap justify-end gap-2 border-t border-line p-3 sm:gap-3 sm:p-6">
            <button className="button secondary max-sm:px-3" type="button" disabled={pending} onClick={cancel}>Cancel</button>
            <button className="button primary max-sm:flex-1 max-sm:px-2 max-sm:whitespace-nowrap" disabled={pending}>
              {!post && <Send className="max-[360px]:hidden" size={17} />}
              {post ? (pending ? "Saving…" : "Save changes") : (pending ? "Publishing…" : "Publish announcement")}
            </button>
          </footer>
        </form>
        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent>
            <AlertDialogTitle className="text-xl font-semibold">Discard changes?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate">Your unsaved changes will be lost.</AlertDialogDescription>
            <div className="flex flex-wrap justify-end gap-3">
              <AlertDialogCancel className="button secondary">Keep editing</AlertDialogCancel>
              <AlertDialogAction className="button destructive" onClick={onClose}>Discard changes</AlertDialogAction>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}

function FieldInfo({ id, value, limit, error }: {
  id: string; value: string; limit: number; error?: string | false;
}) {
  return (
    <div id={id} className="mt-1.5 flex justify-between gap-2 text-xs text-slate">
      <span className="text-error" role="alert">{error}</span>
      <span className="shrink-0">{Array.from(value.trim()).length} / {limit.toLocaleString()}</span>
    </div>
  );
}

export function DeleteAnnouncementDialog({ post, onClose, onExpired, onDeleted, restoreFocus }: DialogProps & {
  post: Announcement; onDeleted: (id: number) => void;
}) {
  const { pending, begin, finish } = useSubmission();
  const [error, setError] = useState("");

  async function remove() {
    if (!begin()) return;
    setError("");
    try {
      const response = await fetch(`/api/announcements/${post.id}`, { method: "DELETE" });
      if (response.status === 401) return onExpired();
      if (!response.ok) {
        setError(failure(response.status));
        return;
      }
      if ((await response.json()).id !== post.id) throw new Error();
      onDeleted(post.id);
    } catch {
      setError("Couldn’t delete this announcement. Check your connection and try again.");
    } finally {
      finish();
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <AlertDialogContent onCloseAutoFocus={restoreFocus}>
        <AlertDialogTitle className="text-xl font-semibold">Delete announcement?</AlertDialogTitle>
        <AlertDialogDescription className="wrap-anywhere text-slate">
          This permanently deletes <strong className="text-ink">“{post.title}”</strong> for everyone. You can’t undo this.
        </AlertDialogDescription>
        {error && <p className="error-box" role="alert">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <AlertDialogCancel className="button secondary" disabled={pending}>Cancel</AlertDialogCancel>
          <button className="button destructive" disabled={pending} onClick={remove}>
            <Trash2 size={17} /> {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
