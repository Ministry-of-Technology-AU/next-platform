import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { CategoryFilter, SkillCategory } from "../types";

interface CategoryPillsProps {
  readonly categories: readonly SkillCategory[];
  readonly counts: Readonly<Record<string, number>>;
  readonly total: number;
  readonly selected: CategoryFilter;
  readonly onSelect: (category: CategoryFilter) => void;
}

export default function CategoryPills({
  categories,
  counts,
  total,
  selected,
  onSelect,
}: CategoryPillsProps) {
  const items: { id: CategoryFilter; label: string; count: number }[] = [
    { id: "all", label: "All", count: total },
    ...categories.map((category) => ({
      id: category.id,
      label: category.label,
      count: counts[category.id] ?? 0,
    })),
  ];

  return (
    <div
      role="group"
      aria-label="Filter by category"
      className="flex gap-2 overflow-x-auto p-1 md:flex-wrap md:overflow-visible"
    >
      {items.map((item) => {
        const active = selected === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => {
              void haptic.select();
              onSelect(item.id);
            }}
            className={cn(
              "flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8 md:text-xs",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:border-primary/50"
            )}
          >
            <span className="font-semibold">{item.label}</span>
            <span
              className={cn(
                "tabular-nums",
                active ? "text-primary-foreground/75" : "text-muted-foreground"
              )}
            >
              {item.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
