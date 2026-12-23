"use client";

import { useSyncExternalStore } from "react";

type Format = "date" | "dateTime" | "time" | "recent" | "relative";

const subscribe = () => () => {};

function write(iso: string, format: Format): string {
  const date = new Date(iso);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  switch (format) {
    case "date":
      return date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) });
    case "time":
      return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    case "recent": // the time when it is today, else the date too
      return write(iso, date.toDateString() === new Date().toDateString() ? "time" : "dateTime");
    case "dateTime":
      return `${write(iso, "date")} at ${write(iso, "time")}`;
    case "relative":
      return relative(date);
  }
}

/** "in 6 days", "tomorrow", "in 3 hours", "2 weeks ago". */
function relative(date: Date): string {
  const minutes = (date.getTime() - Date.now()) / 60_000;
  const words = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
  if (Math.abs(minutes) < 60) return words.format(Math.trunc(minutes) || (minutes < 0 ? -1 : 1), "minute");
  if (Math.abs(minutes) < 60 * 12) return words.format(Math.trunc(minutes / 60), "hour");
  const day = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((day(date) - day(new Date())) / 86_400_000);
  if (days === 0) return "today";
  return Math.abs(days) < 14 ? words.format(days, "day") : words.format(Math.trunc(days / 7), "week");
}

/** Holds the space until the browser fills in the real text. The server does not know the reader's time zone. */
const PLACEHOLDER: Record<Format, string> = {
  date: "Mon, Jan 00",
  dateTime: "Mon, Jan 00 at 00:00 PM",
  time: "00:00 PM",
  recent: "00:00 PM",
  relative: "in 0 days",
};

/** A date in the reader's own time zone. */
export function LocalTime({ iso, format = "dateTime" }: { iso: string; format?: Format }) {
  const text = useSyncExternalStore(
    subscribe,
    () => write(iso, format),
    () => PLACEHOLDER[format],
  );
  return (
    <time dateTime={iso} className={text === PLACEHOLDER[format] ? "invisible" : undefined}>
      {text}
    </time>
  );
}

/** "Due Mon, Dec 28 at 11:59 PM (in 6 days)", or "No due date". */
export function DueDate({ iso }: { iso: string | null }) {
  if (!iso) return <>No due date</>;
  return <DueOn iso={iso} />;
}

function DueOn({ iso }: { iso: string }) {
  const isPast = () => Date.now() > Date.parse(iso);
  const past = useSyncExternalStore(subscribe, isPast, isPast);
  return (
    <>
      {past ? "Was due" : "Due"} <LocalTime iso={iso} />{" "}
      <span className="whitespace-nowrap">
        (<LocalTime iso={iso} format="relative" />)
      </span>
    </>
  );
}
