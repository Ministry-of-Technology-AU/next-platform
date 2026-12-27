import type { CategoryFilter, PeriodFilter, Skill } from "./types";

const DAY_MS = 86_400_000;

export const periodLabels: Record<PeriodFilter, string> = {
  all: "Any time",
  today: "Today",
  week: "This week",
  month: "This month",
};

function periodStart(period: PeriodFilter, now: Date): number {
  switch (period) {
    case "today":
      return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    case "week":
      return now.getTime() - 7 * DAY_MS;
    case "month":
      return now.getTime() - 30 * DAY_MS;
    case "all":
      return Number.NEGATIVE_INFINITY;
  }
}

/** Skills listed within the period that match the search, newest first. */
export function filterSkills(
  skills: readonly Skill[],
  query: string,
  period: PeriodFilter,
  now: Date
): Skill[] {
  const needle = query.trim().toLowerCase();
  const start = periodStart(period, now);

  return skills
    .filter((skill) => {
      if (Date.parse(skill.addedAt) < start) return false;
      if (needle === "") return true;
      return [skill.name, skill.description, skill.author, ...skill.tags]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    })
    .sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
}

export function inCategory(skill: Skill, category: CategoryFilter): boolean {
  return category === "all" || skill.category === category;
}

export function countByCategory(
  skills: readonly Skill[]
): Record<string, number> {
  return skills.reduce<Record<string, number>>((acc, skill) => {
    acc[skill.category] = (acc[skill.category] ?? 0) + 1;
    return acc;
  }, {});
}

export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
