import { ApprovalQueue } from "@/components/money/approval-queue";
export default function Page() {
  return <ApprovalQueue kind="withdrawals" title="Withdrawals" crumbs={["Money", "Withdrawals"]} />;
}
