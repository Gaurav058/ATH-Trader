import type { ComponentType } from "react";
import {
  LayoutDashboard, Bell, Activity, Users, StickyNote, CreditCard,
  Layers, ShieldAlert, Briefcase, LineChart, ClipboardList, FileClock,
  Copy, PieChart, ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, BadgeDollarSign,
  Radar, Eye, AlertTriangle, FileText, Brain, Network, Gauge, Sparkles,
  Flag, Scroll, UserCog, KeySquare, Settings, Terminal, BarChart3,
  Zap, Server, Mail, Ticket, Layers as LayersIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
};
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Command Center",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "Alerts", href: "/alerts", icon: Bell },
      { label: "Activity Feed", href: "/activity", icon: Activity },
    ],
  },
  {
    title: "Clients",
    items: [
      { label: "Clients", href: "/clients", icon: Users },
      { label: "Notes / Cases", href: "/clients?tab=notes", icon: StickyNote },
    ],
  },
  {
    title: "Accounts",
    items: [
      { label: "Trading Accounts", href: "/accounts", icon: CreditCard },
      { label: "Account Groups", href: "/account-groups", icon: Layers },
      { label: "Restrictions / Permissions", href: "/accounts?tab=restrictions", icon: ShieldAlert },
    ],
  },
  {
    title: "Trades",
    items: [
      { label: "Open Trades", href: "/trades/open", icon: LineChart },
      { label: "Orders", href: "/trades/orders", icon: ClipboardList },
      { label: "History", href: "/trades/history", icon: FileClock },
      { label: "Trade Actions", href: "/trades/actions", icon: Briefcase },
      { label: "Copy Trading", href: "/trades/copy", icon: Copy },
      { label: "PAMM / MAM", href: "/trades/pamm", icon: PieChart },
    ],
  },
  {
    title: "Reports",
    items: [
      { label: "Advanced Reports", href: "/reports", icon: BarChart3 },
    ],
  },
  {
    title: "Money",
    items: [
      { label: "Deposits", href: "/money/deposits", icon: ArrowDownToLine },
      { label: "Withdrawals", href: "/money/withdrawals", icon: ArrowUpFromLine },
      { label: "Internal Transfers", href: "/money/transfers", icon: ArrowLeftRight },
      { label: "Credit / Bonus", href: "/money/credits", icon: BadgeDollarSign },
    ],
  },
  {
    title: "Risk & Monitoring",
    items: [
      { label: "Exposure Monitor", href: "/risk/exposure", icon: Radar },
      { label: "B-book Exposure", href: "/risk/bbook-exposure", icon: LayersIcon },
      { label: "Symbol Watch", href: "/risk/symbols", icon: Eye },
      { label: "Margin Alerts", href: "/risk/margin", icon: AlertTriangle },
      { label: "Risk Policy Engine", href: "/risk/policy", icon: Gauge },
      { label: "AI Anomaly Detect", href: "/risk/anomalies", icon: Sparkles },
      { label: "Dealer / Admin Log", href: "/risk/log", icon: FileText },
      { label: "AI Risk Manager", href: "/risk/ai-risk", icon: Brain },
      { label: "LP Bridge Monitor", href: "/risk/lp-bridge", icon: Network },
    ],
  },
  {
    title: "Integrations",
    items: [
      { label: "PSP Integration", href: "/integrations/psp", icon: Zap },
    ],
  },
  {
    title: "Governance",
    items: [
      { label: "Compliance Flags", href: "/governance/compliance", icon: Flag },
      { label: "Audit Trail", href: "/governance/audit", icon: Scroll },
      { label: "Users", href: "/governance/users", icon: UserCog },
      { label: "Roles & Permissions", href: "/governance/roles", icon: KeySquare },
      { label: "Server Management", href: "/governance/server", icon: Server },
      { label: "SMTP Configuration", href: "/governance/smtp", icon: Mail },
      { label: "Terminal Settings", href: "/governance/settings", icon: Settings },
    ],
  },
  {
    title: "Support",
    items: [
      { label: "Support Tickets", href: "/support", icon: Ticket },
    ],
  },
  {
    title: "Utility",
    items: [{ label: "AI Command Console", href: "/ai-console", icon: Terminal }],
  },
];
