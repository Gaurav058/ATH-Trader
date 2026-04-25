import type { ComponentType } from "react";
import {
  Copy, PieChart, CreditCard, ShieldAlert,
  ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Receipt, BarChart3, Landmark,
  LifeBuoy, MessageSquare, UserCircle2, BadgeCheck, FileText,
} from "lucide-react";

type QueryMatcher = {
  equals?: Record<string, string>;
  notEquals?: Record<string, string>;
};

export type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
  featureKey?: string;
  activePaths?: string[];
  queryMatch?: QueryMatcher;
};
export type NavGroup = { title: string; items: NavItem[] };

type SearchParamsLike = {
  get(key: string): string | null;
};

const normalizePath = (path: string) => {
  if (!path) return "/";
  if (path === "/") return path;
  return path.endsWith("/") ? path.slice(0, -1) : path;
};

const queryMatches = (searchParams: SearchParamsLike | null | undefined, queryMatch?: QueryMatcher) => {
  if (!queryMatch) return true;
  const params = searchParams ?? null;

  if (queryMatch.equals) {
    for (const [key, value] of Object.entries(queryMatch.equals)) {
      if ((params?.get(key) ?? null) !== value) {
        return false;
      }
    }
  }

  if (queryMatch.notEquals) {
    for (const [key, value] of Object.entries(queryMatch.notEquals)) {
      if ((params?.get(key) ?? null) === value) {
        return false;
      }
    }
  }

  return true;
};

export function isNavItemActive(item: NavItem, pathname: string, searchParams?: SearchParamsLike | null) {
  const normalizedPath = normalizePath(pathname);
  const itemPaths = (item.activePaths?.length ? item.activePaths : [item.href.split("?")[0]])
    .map((p) => normalizePath(p));

  if (!itemPaths.includes(normalizedPath)) {
    return false;
  }

  return queryMatches(searchParams, item.queryMatch);
}

export const NAV: NavGroup[] = [
  {
    title: "Client Portal",
    items: [
      { label: "My Profile",         href: "/settings/profile",  icon: UserCircle2 },
      { label: "KYC",                href: "/settings/kyc",      icon: BadgeCheck },
      {
        label: "Legal Documents",
        href: "/agreement",
        icon: FileText,
        activePaths: ["/agreement", "/agreement/legal-documents"],
      },
      {
        label: "Bank Details",
        href: "/funds/withdraw?section=bank-details",
        icon: Landmark,
        activePaths: ["/funds/withdraw"],
        queryMatch: { equals: { section: "bank-details" } },
      },
      { label: "Trading Accounts",   href: "/accounts",          icon: CreditCard },
      { label: "Deposit",            href: "/funds/deposit",     icon: ArrowDownToLine },
      {
        label: "Withdrawal",
        href: "/funds/withdraw",
        icon: ArrowUpFromLine,
        activePaths: ["/funds/withdraw"],
        queryMatch: { notEquals: { section: "bank-details" } },
      },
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
