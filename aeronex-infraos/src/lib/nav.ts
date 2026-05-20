import type { ComponentType } from "react";
import {
  LayoutDashboard, Bell, Activity,
  Building2, Globe, LifeBuoy,
  Tags, Radio, Waves, Users2, Briefcase, HeartPulse,
  Wrench, Receipt, PackagePlus, BellRing, Gauge,
  ShieldAlert, KeyRound, ScrollText, BookCheck,
  Settings2, Flag, FileText, Bot, Scale, Lock, Palette, Mail,
  MailOpen, FileDown,
} from "lucide-react";

export type NavLink = { href: string; label: string; icon: ComponentType<{ className?: string }> };
export type NavGroup = { label: string; items: NavLink[] };

export const NAV: NavGroup[] = [
  {
    label: "Command Center",
    items: [
      { href: "/",          label: "Dashboard",     icon: LayoutDashboard },
      { href: "/alerts",    label: "Alerts",        icon: Bell },
      { href: "/activity",  label: "Activity Feed", icon: Activity },
    ],
  },
  {
    label: "Tenants",
    items: [
      { href: "/tenants/registry", label: "Broker Registry",       icon: Building2 },
      { href: "/tenants/domain",   label: "Domain & White Label",  icon: Globe },
      { href: "/tenants/support",  label: "Tenant Support",        icon: LifeBuoy },
    ],
  },
  {
    label: "Trading Infrastructure",
    items: [
      { href: "/trading/symbols",     label: "Symbol Management",             icon: Tags },
      { href: "/trading/feed-bridge", label: "Feed & Bridge Layer",           icon: Radio },
      { href: "/trading/lp",          label: "Liquidity Bridge & LP",         icon: Waves },
      { href: "/trading/copy",        label: "Copy Trading Infrastructure",   icon: Users2 },
      { href: "/trading/pamm",        label: "PAMM / MAM Infrastructure",     icon: Briefcase },
      { href: "/trading/health",      label: "System Health",                 icon: HeartPulse },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/operations/quick-actions", label: "Quick Actions Console",   icon: Wrench },
      { href: "/operations/billing",       label: "Billing & Invoicing",     icon: Receipt },
      { href: "/operations/release",       label: "Release & Update Control", icon: PackagePlus },
      { href: "/operations/notifications", label: "Notification Center",     icon: BellRing },
      { href: "/operations/email-drafts",  label: "Email Drafts",            icon: MailOpen },
      { href: "/operations/monthly-export", label: "Monthly Export",         icon: FileDown },
      { href: "/operations/risk-engine",   label: "Risk Engine Control",     icon: Gauge },
    ],
  },
  {
    label: "Security & Governance",
    items: [
      { href: "/security/cybersecurity", label: "Cybersecurity Layer", icon: ShieldAlert },
      { href: "/security/access",        label: "Access Control",      icon: KeyRound },
      { href: "/security/audit",         label: "Audit Logs",          icon: ScrollText },
      { href: "/security/compliance",    label: "Compliance Controls", icon: BookCheck },
      { href: "/security/ssl",           label: "SSL Calendar",        icon: Lock },
    ],
  },
  {
    label: "Platform Configuration",
    items: [
      { href: "/config/system",         label: "Configuration System", icon: Settings2 },
      { href: "/config/master-controls", label: "Master Controls",     icon: Settings2 },
      { href: "/config/flags",          label: "Feature Flags",        icon: Flag },
      { href: "/config/templates",      label: "Templates",            icon: FileText },
      { href: "/config/templates/branding", label: "Auto-Branding",    icon: Palette },
      { href: "/config/automation",     label: "Automation Rules",     icon: Bot },
      { href: "/config/dealing-policy", label: "Dealing Policy Control", icon: Scale },
      { href: "/config/smtp",           label: "SMTP Configuration",   icon: Mail },
    ],
  },
];

export const COMMAND_MENU = [
  { label: "File", items: ["New Tenant", "Import Tenant Config", "Export Registry", "Switch Environment", "Sign Out"] },
  { label: "Edit", items: ["Find Tenant", "Bulk Update", "Clear Filters", "Reset Layout"] },
  { label: "View", items: ["Pin Environment Ribbon", "Pin Right Drawer", "Compact Density", "Comfortable Density"] },
  { label: "Control Panel", items: [
    "Tenant State Control", "Maintenance Mode", "Module Enable/Disable",
    "Feed Failover", "Re-sync Jobs", "Trigger Invoice Run",
    "Revalidate Domain / SSL", "Security Review", "System Diagnostics",
    "AI Troubleshooting Assistant",
  ]},
  { label: "Tools", items: ["Command Palette", "Global Search", "Keyboard Shortcuts", "Open Terminal Notes"] },
  { label: "Help", items: ["InfraOS Docs", "Ecosystem Constitution", "Release Notes", "Contact Engineering"] },
];
