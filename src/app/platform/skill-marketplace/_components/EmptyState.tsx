import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/haptics";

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
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
      <h3 className="text-base font-bold text-foreground">
        {libraryIsEmpty ? "No skills listed yet" : "No skills match that"}
      </h3>
      <p className="max-w-md text-sm text-muted-foreground">
        {libraryIsEmpty
          ? "Techmin is putting together the first batch. They'll show up here as they're added."
          : "Try a shorter search, or pick another category."}
      </p>
      {hasFilters && (
        <Button
          variant="outline"
          className="rounded-full"
          onClick={() => {
            void haptic.tap();
            onReset();
          }}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
