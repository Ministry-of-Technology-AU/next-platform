import {
  BookOpen,
  Briefcase,
  Code2,
  FlaskConical,
  Landmark,
  PartyPopper,
  Palette,
  Users,
} from "lucide-react";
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
    icon: BookOpen,
  },
  {
    id: "research",
    label: "Research and writing",
    blurb: "Papers, citations, theses",
    icon: FlaskConical,
  },
  {
    id: "code-data",
    label: "Code and data",
    blurb: "Projects, analysis, debugging",
    icon: Code2,
  },
  {
    id: "careers",
    label: "Careers and internships",
    blurb: "CVs, outreach, interviews",
    icon: Briefcase,
  },
  {
    id: "campus",
    label: "Campus life",
    blurb: "Rooms, rides, routines",
    icon: Users,
  },
  {
    id: "clubs-events",
    label: "Clubs and events",
    blurb: "Posters, schedules, recruitment",
    icon: PartyPopper,
  },
  {
    id: "design-media",
    label: "Design and media",
    blurb: "Slides, graphics, video",
    icon: Palette,
  },
  {
    id: "admin-money",
    label: "Admin and money",
    blurb: "Forms, budgets, paperwork",
    icon: Landmark,
  },
];

export const searchSuggestions: readonly string[] = [
  "Revise for finals",
  "Write a literature review",
  "Prepare for an interview",
  "Plan a club event",
];
