import { PageHeader } from "./page-header";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function StubPage({
  crumbs,
  title,
  description,
}: {
  crumbs: string[];
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-3 p-4">
      <PageHeader crumbs={crumbs} title={title} actions={<Badge tone="warn">Scaffolded</Badge>} />
      <Card>
        <CardHeader title="Module Scope" />
        <CardBody className="text-sm text-fgdim">
          <p>{description}</p>
          <p className="mt-2 text-2xs">
            Backed by the AeroNex InfraOS Master Prompt v2. This route is scaffolded and awaiting data grid, drawer wiring, and backend services in the next build pass.
          </p>
        </CardBody>
      </Card>
    </div>
  );
}
