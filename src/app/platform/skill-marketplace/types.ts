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
}

export interface Skill {
  readonly slug: string;
  readonly name: string;
  readonly description: string;
  readonly category: SkillCategoryId;
  readonly tags: readonly string[];
  readonly author: string;
  readonly isNew?: boolean;
  /** ISO timestamp of when the skill was listed. */
  readonly addedAt: string;
  readonly authorHandle?: string;
  readonly version?: string;
  readonly views?: number;
  readonly saves?: number;
  /** Where the row links to. Rows without one are not clickable. */
  readonly href?: string;
}

export type CategoryFilter = SkillCategoryId | "all";

export type PeriodFilter = "today" | "week" | "month" | "all";
