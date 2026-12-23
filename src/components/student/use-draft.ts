"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DraftSaver, type DraftSaverOptions, type DraftSnapshot } from "./draft-saver";

/** Autosaved answers for one attempt. The options are read once: give the component a new `key` for another attempt. */
export function useDraft(options: Omit<DraftSaverOptions, "storage">): { draft: DraftSnapshot; saver: DraftSaver } {
  const [saver] = useState(() => new DraftSaver({ ...options, storage: browserStorage() }));
  const draft = useSyncExternalStore(saver.subscribe, saver.getSnapshot, saver.getSnapshot);

  useEffect(() => {
    saver.start();
    const save = () => void saver.flush();
    const onHide = () => document.visibilityState === "hidden" && save();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!saver.hasUnsaved) return;
      save();
      event.preventDefault();
    };
    // Links inside the app do not trigger beforeunload. A save that is simply on its way finishes by itself;
    // only ask when saving is not working.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const failing = ["offline", "refused", "slow"].includes(saver.getSnapshot().status);
      if (!link || link.getAttribute("target") === "_blank" || !failing || !saver.hasUnsaved) return;
      if (window.confirm("Your latest answers have not been saved yet. Leave this page anyway?")) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("online", save);
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("online", save);
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("click", onClick, true);
      saver.stop();
    };
  }, [saver]);

  return { draft, saver };
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}
