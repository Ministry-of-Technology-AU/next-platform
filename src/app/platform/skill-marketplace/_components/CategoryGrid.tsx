import { LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CategoryFilter, SkillCategory } from "../types";

interface CategoryGridProps {
  readonly categories: readonly SkillCategory[];
  readonly counts: Readonly<Record<string, number>>;
  readonly selected: CategoryFilter;
  readonly onSelect: (category: CategoryFilter) => void;
}

interface CategoryTileProps {
  readonly label: string;
  readonly blurb: string;
  readonly count: number;
  readonly active: boolean;
  readonly icon: React.ComponentType<{ className?: string }>;
  readonly onClick: () => void;
}

function CategoryTile({
  label,
  blurb,
  count,
  active,
  icon: Icon,
  onClick,
}: CategoryTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex h-full flex-col gap-2 rounded-xl border p-4 text-left shadow-lg transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "bg-white hover:border-primary dark:bg-black"
      )}
    >
      <Icon className="h-6 w-6" aria-hidden="true" />
      <span className="font-heading font-semibold leading-tight">{label}</span>
      <span
        className={cn(
          "text-xs",
          active ? "text-primary-foreground/80" : "text-muted-foreground"
        )}
      >
        {blurb}
      </span>
      <span
        className={cn(
          "mt-auto text-xs font-medium",
          active ? "text-primary-foreground" : "text-primary"
        )}
      >
        {count} {count === 1 ? "skill" : "skills"}
      </span>
    </button>
  );
}

export default function CategoryGrid({
  categories,
  counts,
  selected,
  onSelect,
}: CategoryGridProps) {
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);

  return (
    <section aria-labelledby="skill-categories-heading" className="space-y-4">
      <h2
        id="skill-categories-heading"
        className="font-heading text-xl font-semibold"
      >
        Browse by what you are doing
      </h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <CategoryTile
          label="Everything"
          blurb="All skills in one list"
          count={total}
          active={selected === "all"}
          icon={LayoutGrid}
          onClick={() => onSelect("all")}
        />
        {categories.map((category) => (
          <CategoryTile
            key={category.id}
            label={category.label}
            blurb={category.blurb}
            count={counts[category.id] ?? 0}
            active={selected === category.id}
            icon={category.icon}
            onClick={() => onSelect(category.id)}
          />
        ))}
      </div>
    </section>
  );
}
