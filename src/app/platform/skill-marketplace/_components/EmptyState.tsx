import { PackageOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EmptyStateProps {
  readonly hasFilters: boolean;
  readonly totalSkills: number;
  readonly onReset: () => void;
}

export default function EmptyState({
  hasFilters,
  totalSkills,
  onReset,
}: EmptyStateProps) {
  const libraryIsEmpty = totalSkills === 0;

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-white px-6 py-12 text-center dark:bg-black">
      <PackageOpen className="h-10 w-10 text-primary" aria-hidden="true" />
      <h3 className="font-heading text-lg font-semibold">
        {libraryIsEmpty ? "The shelves are empty for now" : "Nothing matches that"}
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        {libraryIsEmpty
          ? "Techmin is putting together the first batch of skills. Check back soon."
          : "Try a shorter search, or pick another category."}
      </p>
      {hasFilters && (
        <Button variant="outline" onClick={onReset}>
          Clear search and filters
        </Button>
      )}
    </div>
  );
}
