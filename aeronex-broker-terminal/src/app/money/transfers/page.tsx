import { ApprovalQueue } from "@/components/money/approval-queue";
export default function Page() {
  return <ApprovalQueue kind="transfers" title="Internal Transfers" crumbs={["Money", "Internal Transfers"]} />;
}
