import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { haptic } from "@/lib/haptics";
import type { PeriodFilter } from "../types";
import { periodLabels } from "../utils";

interface SkillSearchProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly period: PeriodFilter;
  readonly onPeriodChange: (period: PeriodFilter) => void;
}

const periods: readonly PeriodFilter[] = ["all", "today", "week", "month"];

export default function SkillSearch({
  value,
  onChange,
  period,
  onPeriodChange,
}: SkillSearchProps) {
  return (
    <div className="flex items-center gap-2 px-1">
      <div className="relative min-w-0 flex-1 sm:max-w-sm">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search skills"
          aria-label="Search skills"
          className="h-10 rounded-full bg-card pl-10 text-sm"
        />
      </div>
      <Select
        value={period}
        onValueChange={(value) => {
          const next = periods.find((item) => item === value);
          if (!next) return;
          void haptic.select();
          onPeriodChange(next);
        }}
      >
        <SelectTrigger
          aria-label="When the skill was added"
          className="!h-10 w-auto gap-2 rounded-full bg-card px-4 text-sm"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {periods.map((item) => (
            <SelectItem key={item} value={item}>
              {periodLabels[item]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
