import { Sparkles } from "lucide-react";
import PageTitle from "@/components/page-title";
import SkillMarketplaceClient from "./client";

export const dynamic = "force-dynamic";

export default async function SkillMarketplacePage() {
  return (
    <div className="container max-w-7xl py-8">
      <PageTitle
        text="There's a skill for that"
        icon={Sparkles}
        subheading="Ready-made Claude skills for Ashoka problems. Search for the thing you are stuck on, or browse by what you are doing this week."
      />
      <SkillMarketplaceClient />
    </div>
  );
}
