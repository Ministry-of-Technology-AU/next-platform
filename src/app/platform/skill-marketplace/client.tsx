"use client";

import { useMemo, useState } from "react";
import type { CategoryFilter, PeriodFilter } from "./types";
import { categories, skills } from "./data";
import { countByCategory, filterSkills, inCategory } from "./utils";
import SkillSearch from "./_components/SkillSearch";
import CategoryPills from "./_components/CategoryGrid";
import SkillCard from "./_components/SkillCard";
import EmptyState from "./_components/EmptyState";

export default function SkillMarketplaceClient() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [now] = useState(() => new Date());

  const matching = useMemo(
    () => filterSkills(skills, query, period, now),
    [query, period, now]
  );
  const counts = useMemo(() => countByCategory(matching), [matching]);
  const results = useMemo(
    () => matching.filter((skill) => inCategory(skill, category)),
    [matching, category]
  );

  return (
    <div className="space-y-3 pt-5">
      <SkillSearch
        value={query}
        onChange={setQuery}
        period={period}
        onPeriodChange={setPeriod}
      />
      <CategoryPills
        categories={categories}
        counts={counts}
        total={matching.length}
        selected={category}
        onSelect={setCategory}
      />

      {results.length === 0 ? (
        <EmptyState
          hasFilters={query.trim() !== "" || category !== "all" || period !== "all"}
          totalSkills={skills.length}
          onReset={() => {
            setQuery("");
            setCategory("all");
            setPeriod("all");
          }}
        />
      ) : (
        <div
          role="region"
          aria-label="Skills"
          tabIndex={0}
          className="rounded-xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-h-[max(24rem,calc(100dvh-17rem))] md:overflow-y-auto"
        >
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((skill) => (
              <SkillCard
                key={skill.slug}
                skill={skill}
                now={now}
                categoryLabel={
                  categories.find((item) => item.id === skill.category)?.label ?? ""
                }
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
