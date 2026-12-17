import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface SkillSearchProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly suggestions: readonly string[];
}

export default function SkillSearch({
  value,
  onChange,
  suggestions,
}: SkillSearchProps) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="What are you trying to get done?"
          aria-label="Search skills"
          className="h-12 rounded-xl pl-12 text-base shadow-lg"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Try:</span>
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onChange(suggestion)}
            className="rounded-full border px-3 py-1 text-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}
