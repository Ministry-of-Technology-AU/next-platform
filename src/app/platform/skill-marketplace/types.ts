import type { ComponentType } from "react";

export type SkillCategoryId =
  | "study"
  | "research"
  | "code-data"
  | "careers"
  | "campus"
  | "clubs-events"
  | "design-media"
  | "admin-money";

export interface SkillCategory {
  readonly id: SkillCategoryId;
  readonly label: string;
  readonly blurb: string;
  readonly icon: ComponentType<{ className?: string }>;
}

export interface Skill {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly category: SkillCategoryId;
  readonly tags: readonly string[];
  readonly author: string;
  readonly isNew?: boolean;
}

export type CategoryFilter = SkillCategoryId | "all";
