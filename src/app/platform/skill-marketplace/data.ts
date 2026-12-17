import type { Skill, SkillCategory } from "./types";

/**
 * No skills are listed yet. The first batch will be added here, and later
 * this will come from Strapi through a server route.
 */
export const skills: readonly Skill[] = [];

export const categories: readonly SkillCategory[] = [
  {
    id: "study",
    label: "Study and exams",
    blurb: "Notes, revision, problem sets",
  },
  {
    id: "research",
    label: "Research and writing",
    blurb: "Papers, citations, theses",
  },
  {
    id: "code-data",
    label: "Code and data",
    blurb: "Projects, analysis, debugging",
  },
  {
    id: "careers",
    label: "Careers and internships",
    blurb: "CVs, outreach, interviews",
  },
  {
    id: "campus",
    label: "Campus life",
    blurb: "Rooms, rides, routines",
  },
  {
    id: "clubs-events",
    label: "Clubs and events",
    blurb: "Posters, schedules, recruitment",
  },
  {
    id: "design-media",
    label: "Design and media",
    blurb: "Slides, graphics, video",
  },
  {
    id: "admin-money",
    label: "Admin and money",
    blurb: "Forms, budgets, paperwork",
  },
];
