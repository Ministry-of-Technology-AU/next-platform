import type { CategoryFilter, Skill } from "./types";

export function filterSkills(
  skills: readonly Skill[],
  query: string,
  category: CategoryFilter
): Skill[] {
  const needle = query.trim().toLowerCase();

  return skills.filter((skill) => {
    if (category !== "all" && skill.category !== category) {
      return false;
    }
    if (needle === "") {
      return true;
    }
    const haystack = [skill.name, skill.description, skill.author, ...skill.tags]
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function countByCategory(
  skills: readonly Skill[]
): Record<string, number> {
  return skills.reduce<Record<string, number>>((acc, skill) => {
    acc[skill.category] = (acc[skill.category] ?? 0) + 1;
    return acc;
  }, {});
}
