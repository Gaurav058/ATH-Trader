import { ApprovalQueue } from "@/components/money/approval-queue";
export default function Page() {
  return <ApprovalQueue kind="deposits" title="Deposits" crumbs={["Money", "Deposits"]} />;
}
