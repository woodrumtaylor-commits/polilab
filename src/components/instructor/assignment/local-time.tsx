"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False while rendering on the server and hydrating, so time zones never cause a mismatch. */
export function useInBrowser(): boolean {
  return useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
}

/** A moment in the reader's own time zone: "Tue, Jan 12, 11:59 PM". */
export function LocalTime({ value }: { value: Date | string }) {
  const inBrowser = useInBrowser();
  const date = new Date(value);
  return (
    <time dateTime={date.toISOString()} className={inBrowser ? undefined : "invisible"}>
      {formatMoment(date, inBrowser ? undefined : "UTC")}
    </time>
  );
}

function formatMoment(date: Date, timeZone?: string): string {
  return date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}
