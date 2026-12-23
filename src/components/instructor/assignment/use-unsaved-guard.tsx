"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "./confirm-dialog";

/** The part of the Navigation API used here; not every browser has it. */
interface TraverseEvent extends Event {
  navigationType: string;
}

/**
 * Asks before leaving the page while something is unsaved: closing or reloading the tab, following a link,
 * signing out, and Back/Forward in browsers that allow it to be stopped.
 * Render `dialog`. Call `release()` before navigating away on purpose.
 */
export function useUnsavedGuard(dirty: boolean, what: string): { dialog: ReactNode; release: () => void } {
  const router = useRouter();
  const active = useRef(false);
  const [leave, setLeave] = useState<{ go: () => void } | null>(null);

  useEffect(() => {
    active.current = dirty;
  }, [dirty]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (active.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      if (!active.current || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return; // beforeunload covers other sites
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setLeave({ go: () => router.push(url.pathname + url.search + url.hash) });
    };
    const onSubmit = (event: SubmitEvent) => {
      // Only forms outside the page body, such as Sign out, take the instructor away.
      const form = event.target;
      if (!active.current || !(form instanceof HTMLFormElement) || form.closest("main")) return;
      event.preventDefault();
      event.stopPropagation();
      setLeave({ go: () => form.requestSubmit() });
    };
    const onTraverse = (event: Event) => {
      if (!active.current || !event.cancelable || (event as TraverseEvent).navigationType !== "traverse") return;
      if (!window.confirm("You have unsaved changes. Leave this page and lose them?")) event.preventDefault();
    };
    const navigation = (window as { navigation?: EventTarget }).navigation;
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    navigation?.addEventListener("navigate", onTraverse);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
      navigation?.removeEventListener("navigate", onTraverse);
    };
  }, [router]);

  const release = useCallback(() => {
    active.current = false;
  }, []);

  const dialog = (
    <ConfirmDialog
      open={leave !== null}
      title="Leave without saving?"
      confirmLabel="Leave without saving"
      cancelLabel="Stay on this page"
      danger
      onClose={() => setLeave(null)}
      onConfirm={() => {
        release();
        setLeave(null);
        leave?.go();
      }}
    >
      <p>{what} If you leave now, your unsaved changes are lost.</p>
    </ConfirmDialog>
  );
  return { dialog, release };
}
