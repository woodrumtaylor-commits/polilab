"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * A date in the viewer's own time zone. Nothing but a placeholder is rendered on the server, so server and
 * browser never disagree.
 */
export function LocalDate({ value, withTime = false }: { value: Date | string; withTime?: boolean }) {
  const date = new Date(value);
  const text = useSyncExternalStore(
    subscribe,
    () =>
      date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      }),
    () => "…",
  );
  return <time dateTime={date.toISOString()}>{text}</time>;
}
