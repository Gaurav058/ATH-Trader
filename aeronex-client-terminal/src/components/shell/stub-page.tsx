import { PageHeader } from "./page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function StubPage({ crumbs, title, description }: { crumbs: string[]; title: string; description: string }) {
  return (
    <div className="space-y-3">
      <PageHeader crumbs={crumbs} title={title} actions={<Badge tone="warn">Scaffolded</Badge>} />
      <Card>
        <CardHeader title="About this page" />
        <CardBody className="text-sm text-fgdim">
          <p>{description}</p>
          <p className="mt-2 text-2xs">
            Scaffolded per AeroNex Client Trading Terminal Master Prompt v2. Awaiting full module build-out in the next pass.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
