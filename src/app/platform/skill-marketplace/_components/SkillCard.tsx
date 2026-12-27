import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import type { Skill } from "../types";
import { timeAgo } from "../utils";

interface SkillCardProps {
  readonly skill: Skill;
  readonly categoryLabel: string;
  readonly now: Date;
}

export default function SkillCard({ skill, categoryLabel, now }: SkillCardProps) {
  return (
    <li
      className={cn(
        "relative flex min-h-32 flex-col rounded-xl border border-border bg-card p-4 shadow-sm",
        skill.href &&
          "transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-md focus-within:ring-2 focus-within:ring-ring"
      )}
    >
      <p className="text-[11px] font-semibold text-primary dark:text-primary-bright">
        {categoryLabel}
      </p>
      <h3 className="!mb-0 mt-1 !text-left !text-sm font-bold leading-snug text-foreground">
        {skill.href ? (
          <a
            href={skill.href}
            onClick={() => void haptic.press()}
            className="outline-none after:absolute after:inset-0 after:rounded-xl"
          >
            {skill.name}
          </a>
        ) : (
          skill.name
        )}
      </h3>
      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        {skill.description}
      </p>
      <div className="mt-auto flex items-baseline justify-between gap-3 pt-3 text-[11px] text-muted-foreground">
        <span className="truncate">{skill.author}</span>
        <time className="shrink-0 tabular-nums" dateTime={skill.addedAt}>
          {timeAgo(skill.addedAt, now)} ago
        </time>
      </div>
    </li>
  );
}
