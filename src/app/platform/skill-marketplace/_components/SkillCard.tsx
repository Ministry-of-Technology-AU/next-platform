import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { Skill } from "../types";

interface SkillCardProps {
  readonly skill: Skill;
}

export default function SkillCard({ skill }: SkillCardProps) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="font-heading text-lg">{skill.name}</CardTitle>
          {skill.isNew && <Badge>New</Badge>}
        </div>
        <CardDescription>{skill.description}</CardDescription>
      </CardHeader>
      <CardContent className="mt-auto space-y-3">
        <div className="flex flex-wrap gap-2">
          {skill.tags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Built by {skill.author}</p>
      </CardContent>
    </Card>
  );
}
