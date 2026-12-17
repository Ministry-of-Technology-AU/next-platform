"use client";

import { useMemo, useState } from "react";
import type { CategoryFilter } from "./types";
import { categories, searchSuggestions as suggestions, skills } from "./data";
import { countByCategory, filterSkills } from "./utils";
import SkillSearch from "./_components/SkillSearch";
import CategoryGrid from "./_components/CategoryGrid";
import SkillCard from "./_components/SkillCard";
import EmptyState from "./_components/EmptyState";

export default function SkillMarketplaceClient() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");

  const counts = useMemo(() => countByCategory(skills), []);
  const results = useMemo(
    () => filterSkills(skills, query, category),
    [query, category]
  );

  const activeCategory = categories.find((item) => item.id === category);
  const heading = activeCategory ? activeCategory.label : "All skills";

  return (
    <div className="space-y-8 pt-6">
      <SkillSearch
        value={query}
        onChange={setQuery}
        suggestions={suggestions}
      />

      <CategoryGrid
        categories={categories}
        counts={counts}
        selected={category}
        onSelect={setCategory}
      />

      <section aria-labelledby="skill-results-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2
            id="skill-results-heading"
            className="font-heading text-xl font-semibold"
          >
            {heading}
          </h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {results.length} {results.length === 1 ? "skill" : "skills"}
          </p>
        </div>

        {results.length === 0 ? (
          <EmptyState
            hasFilters={query.trim() !== "" || category !== "all"}
            totalSkills={skills.length}
            onReset={() => {
              setQuery("");
              setCategory("all");
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((skill) => (
              <SkillCard key={skill.slug} skill={skill} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
