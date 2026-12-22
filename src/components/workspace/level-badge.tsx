import type { MeasurementLevel } from "@/lib/data/types";
import { Badge, type BadgeTone } from "@/components/ui";

const LEVELS: Record<MeasurementLevel, { label: string; tone: BadgeTone; title: string }> = {
  nominal: { label: "Categories", tone: "neutral", title: "Nominal: categories with no natural order" },
  ordinal: { label: "Ordered", tone: "brand", title: "Ordinal: categories that go from low to high" },
  interval: { label: "Number", tone: "green", title: "Interval: a number you can average" },
};

export function levelTitle(level: MeasurementLevel): string {
  return LEVELS[level].title;
}

/** Measurement level in student language; the textbook term is in the tooltip. */
export function LevelBadge({ level }: { level: MeasurementLevel }) {
  const { label, tone, title } = LEVELS[level];
  return (
    <span title={title} className="shrink-0">
      <Badge tone={tone} className="!px-1.5 !text-[11px]">
        {label}
      </Badge>
    </span>
  );
}
