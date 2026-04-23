import type { ComponentType } from "react";
import {
  Copy, PieChart, CreditCard, ShieldAlert,
  ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Receipt, BarChart3, Landmark,
  LifeBuoy, MessageSquare, UserCircle2, BadgeCheck, FileText,
} from "lucide-react";

export type NavItem = { label: string; href: string; icon: ComponentType<{ className?: string }>; badge?: string; featureKey?: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Client Portal",
    items: [
      { label: "My Profile",         href: "/settings/profile",  icon: UserCircle2 },
      { label: "KYC",                href: "/settings/kyc",      icon: BadgeCheck },
      { label: "Legal Documents",    href: "/agreement",         icon: FileText },
      { label: "Bank Details",       href: "/funds/withdraw",    icon: Landmark },
      { label: "Trading Accounts",   href: "/accounts",          icon: CreditCard },
      { label: "Deposit",            href: "/funds/deposit",     icon: ArrowDownToLine },
      { label: "Withdrawal",         href: "/funds/withdraw",    icon: ArrowUpFromLine },
      { label: "Internal Transfer",  href: "/funds/transfer",    icon: ArrowLeftRight },
      { label: "Transaction History", href: "/funds/history",    icon: Receipt },
      { label: "Copy Trading",       href: "/copy",              icon: Copy, featureKey: "COPY_TRADING" },
      { label: "MAM/PAMM",           href: "/pamm",              icon: PieChart, featureKey: "PAMM_MAM" },
      { label: "Notices",            href: "/accounts/notices",  icon: ShieldAlert },
      { label: "Support",            href: "/support",           icon: LifeBuoy },
      { label: "Emails",             href: "/support/messages",  icon: MessageSquare },
      { label: "Reports",            href: "/funds/reports",     icon: BarChart3 },
    ],
  },
];
