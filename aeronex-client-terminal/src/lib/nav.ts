import type { ComponentType } from "react";
import {
  CandlestickChart, Eye, ListOrdered, ClipboardList, FileClock, Copy, PieChart,
  CreditCard, Gauge, Sliders, ShieldAlert,
  ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Receipt, BarChart3,
  LifeBuoy, Ticket as TicketIcon, MessageSquare,
  UserCircle2, Lock, Settings2, BadgeCheck, Bell, KeyRound,
} from "lucide-react";

export type NavItem = { label: string; href: string; icon: ComponentType<{ className?: string }>; badge?: string; featureKey?: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Trading",
    items: [
      { label: "Trading Terminal",   href: "/terminal",   icon: CandlestickChart },
      { label: "Dashboard",          href: "/accounts/performance", icon: Gauge },
      { label: "Market Watch",      href: "/market",     icon: Eye },
      { label: "Open Positions",    href: "/positions",  icon: ListOrdered },
      { label: "Orders",            href: "/orders",     icon: ClipboardList },
      { label: "History",           href: "/history",    icon: FileClock },
      { label: "Copy Trading",      href: "/copy",       icon: Copy,     featureKey: "COPY_TRADING" },
      { label: "PAMM / MAM",        href: "/pamm",       icon: PieChart, featureKey: "PAMM_MAM" },
    ],
  },
  {
    title: "Accounts",
    items: [
      { label: "My Accounts",          href: "/accounts",             icon: CreditCard },
      { label: "Account Performance",  href: "/accounts/performance", icon: Gauge },
      { label: "Leverage & Settings",  href: "/accounts/leverage",    icon: Sliders },
      { label: "Notices / Restrictions", href: "/accounts/notices",   icon: ShieldAlert },
    ],
  },
  {
    title: "Funds",
    items: [
      { label: "Deposit",             href: "/funds/deposit",  icon: ArrowDownToLine },
      { label: "Withdraw",            href: "/funds/withdraw", icon: ArrowUpFromLine },
      { label: "Internal Transfer",   href: "/funds/transfer", icon: ArrowLeftRight },
      { label: "Transaction History", href: "/funds/history",  icon: Receipt },
      { label: "Reports",             href: "/funds/reports",  icon: BarChart3 },
    ],
  },
  {
    title: "Support",
    items: [
      { label: "Help Center", href: "/support/help",     icon: LifeBuoy },
      { label: "Tickets",     href: "/support/tickets",  icon: TicketIcon },
      { label: "Messages",    href: "/support/messages", icon: MessageSquare },
    ],
  },
  {
    title: "Settings",
    items: [
      { label: "Profile",     href: "/settings/profile",     icon: UserCircle2 },
      { label: "Security",    href: "/settings/security",    icon: Lock },
      { label: "KYC",         href: "/settings/kyc",         icon: BadgeCheck },
      { label: "Preferences",    href: "/settings/preferences",    icon: Settings2 },
      { label: "Notifications",  href: "/settings/notifications",  icon: Bell },
      { label: "API Keys",       href: "/settings/api-keys",       icon: KeyRound },
    ],
  },
];
