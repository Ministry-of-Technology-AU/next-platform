export const batches = [
  { name: "UG2023", email: "ug2023@ashoka.edu.in" },
  { name: "UG2024", email: "ug2024@ashoka.edu.in" },
  { name: "UG2025", email: "ug2025@ashoka.edu.in" },
  { name: "UG2026", email: "ug2026@ashoka.edu.in" },
];

export type MajorCategory = "pure" | "interdisciplinary";
export type DegreeType = "B.A. Hons." | "B.Sc. Hons.";

export interface MajorEntry {
  /** Official AMS / course-code prefix when an exact code exists, or null if unmapped. */
  code: string | null;
  name: string;
  degree: DegreeType;
  category: MajorCategory;
}

/** Pure majors listed on https://www.ashoka.edu.in/programme/majors/ */
export const PURE_MAJORS: ReadonlyArray<MajorEntry> = [
  { code: "BIO", name: "Biology", degree: "B.Sc. Hons.", category: "pure" },
  { code: "CHM", name: "Chemistry", degree: "B.Sc. Hons.", category: "pure" },
  { code: "CS", name: "Computer Science", degree: "B.Sc. Hons.", category: "pure" },
  { code: null, name: "Computer Science and Artificial Intelligence", degree: "B.Sc. Hons.", category: "pure" },
  { code: "ECO", name: "Economics", degree: "B.A. Hons.", category: "pure" },
  { code: "ENG", name: "English", degree: "B.A. Hons.", category: "pure" },
  { code: "HIS", name: "History", degree: "B.A. Hons.", category: "pure" },
  { code: "IR", name: "International Relations", degree: "B.A. Hons.", category: "pure" },
  { code: null, name: "Management", degree: "B.Sc. Hons.", category: "pure" },
  { code: "MAT", name: "Mathematics", degree: "B.Sc. Hons.", category: "pure" },
  { code: "PHI", name: "Philosophy", degree: "B.A. Hons.", category: "pure" },
  { code: "PHY", name: "Physics", degree: "B.Sc. Hons.", category: "pure" },
  { code: "POL", name: "Political Science", degree: "B.A. Hons.", category: "pure" },
  { code: "PSY", name: "Psychology", degree: "B.Sc. Hons.", category: "pure" },
  { code: "SOA", name: "Sociology/Anthropology", degree: "B.A. Hons.", category: "pure" },
];

/** Interdisciplinary majors listed on https://www.ashoka.edu.in/programme/interdisciplinary-majors/ */
export const INTERDISCIPLINARY_MAJORS: ReadonlyArray<MajorEntry> = [
  { code: "CSENT", name: "Computer Science and Entrepreneurial Leadership", degree: "B.Sc. Hons.", category: "interdisciplinary" },
  { code: "MATCS", name: "Mathematics and Computer Science", degree: "B.Sc. Hons.", category: "interdisciplinary" },
  { code: "ENGCW", name: "English and Creative Writing", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "ECOFIN", name: "Economics and Finance", degree: "B.Sc. Hons.", category: "interdisciplinary" },
  { code: "ECOHIS", name: "Economics and History", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "ENGMS", name: "English and Media Studies", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "ENGPA", name: "English and Performing Arts", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "HISIR", name: "History and International Relations", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "PPE", name: "Politics, Philosophy and Economics", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "PHICS", name: "Computer Science and Philosophy", degree: "B.A. Hons.", category: "interdisciplinary" },
  { code: "ECOPUB", name: "Economics and Public Policy", degree: "B.A. Hons.", category: "interdisciplinary" },
];

/** Combined catalog of all Ashoka undergraduate majors (pure and interdisciplinary). */
export const MAJORS_CATALOG: ReadonlyArray<MajorEntry> = [
  ...PURE_MAJORS,
  ...INTERDISCIPLINARY_MAJORS,
];

/** Display names list for dropdowns (kept backwards-compatible with "Select Major" at index 0). */
export const majors: string[] = [
  "Select Major",
  ...MAJORS_CATALOG.map((major) => major.name),
];

/** Mapped non-major academic departments, minors, concentrations, and programmes from AMS codes. */
export const NON_MAJOR_DEPARTMENT_CODES: Readonly<Record<string, string>> = {
  AST: "Astronomy",
  CC: "Co-Curricular",
  CHI: "China Studies",
  CLA: "Co-Curricular Language Arts",
  CPA: "Co-Curricular Performing Arts",
  CT: "Critical Thinking",
  CVA: "Co-Curricular Visual Arts",
  CW: "Creative Writing",
  CWC: "Centre for Writing and Communication",
  DH: "Digital Humanities",
  ENT: "Entrepreneurship",
  ES: "Environmental Studies",
  FC: "Foundation Course",
  FIN: "Finance",
  LAN: "Languages",
  MLS: "Master of Liberal Studies",
  MS: "Media Studies",
  OTH: "Other",
  PA: "Performing Arts",
  PSYPHI: "Psychology and Philosophy",
  PUB: "Public Policy",
  SAN: "Sanskrit",
  SE: "Sports and Exercise",
  VA: "Visual Arts",
  YIF: "Young India Fellowship",
  YSP: "Young Scholars Programme",
};

/** Full mapping from AMS subject/major code to display name. */
export const DEPARTMENT_CODE_MAP: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    MAJORS_CATALOG
      .filter((major): major is MajorEntry & { code: string } => major.code !== null)
      .map((major) => [major.code, major.name])
  ),
  ...NON_MAJOR_DEPARTMENT_CODES,
};

/** Legacy or alternate prefixes mapped onto canonical AMS codes. */
export const DEPARTMENT_CODE_ALIASES: Readonly<Record<string, string>> = {
  MATH: "MAT",
  CHEM: "CHM",
  HIST: "HIS",
  PHIL: "PHI",
  EVS: "ES",
  SOC: "SOA",
};

export const DEFAULT_DEPARTMENT_NAME = "General Studies";

function resolveCodePrefix(rawSegment: string): string | null {
  const prefix = rawSegment.trim().split("-")[0]?.trim().toUpperCase() ?? "";
  if (!prefix) return null;
  const canonical = DEPARTMENT_CODE_ALIASES[prefix] ?? prefix;
  return DEPARTMENT_CODE_MAP[canonical] ?? null;
}

/** Resolves a course code (e.g. "CS-1102-1" or "BIO-3012/ ES-3301-1") to its primary department name. */
export function getDepartmentFromCourseCode(courseCode: string): string {
  const firstSegment = courseCode.split("/")[0] ?? "";
  return resolveCodePrefix(firstSegment) ?? DEFAULT_DEPARTMENT_NAME;
}

/** Resolves all mapped departments in a possibly cross-listed course code (e.g. "MAT-1001/ CS-2210/ PHY-1001-1"). */
export function getDepartmentsFromCourseCode(courseCode: string): string[] {
  const seen = new Set<string>();
  for (const segment of courseCode.split("/")) {
    const dept = resolveCodePrefix(segment);
    if (dept) seen.add(dept);
  }
  return seen.size > 0 ? Array.from(seen) : [DEFAULT_DEPARTMENT_NAME];
}
