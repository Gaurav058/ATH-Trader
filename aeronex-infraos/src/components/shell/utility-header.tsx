"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useShell } from "./shell-context";
import { Search, Bell, ShieldCheck, LifeBuoy, ChevronDown, Cog, LogOut, User, Settings, KeyRound, Sun, Moon } from "lucide-react";
import { cn } from "@/lib/cn";
import { useTheme } from "@/components/theme-provider";

const ENV_STYLES: Record<string, string> = {
  PROD:  "bg-bad/10 text-bad border-bad/30",
  STAGE: "bg-warn/10 text-warn border-warn/30",
  DEV:   "bg-info/10 text-info border-info/30",
};

export function UtilityHeader() {
  const router = useRouter();
  const { env, setEnv, role, setCmdOpen, ribbonPinned } = useShell();
  const { theme, toggle } = useTheme();
  const [profileOpen, setProfileOpen] = React.useState(false);
  const profileRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <header className="flex min-h-[56px] items-center justify-between border-b border-line bg-ink-900 px-4 py-2 text-sm shadow-panel">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/avora-mark.png"
              alt="AVORA CAPITAL"
              className="h-6 w-auto object-contain"
            />
            <span className="text-[13px] font-semibold tracking-[0.06em] text-fg">AVORA CAPITAL InfraOS</span>
            <span className="hidden text-muted lg:inline">· Provider Control Plane</span>
          </div>

          <span className={cn(
            "rounded border px-1.5 py-0.5 text-2xs uppercase tracking-widest",
            ENV_STYLES[env],
            ribbonPinned && "font-bold shadow-sm shadow-current",
          )}>
            {env}{ribbonPinned ? " \u00b7 pinned" : ""}
          </span>
          <select
            value={env}
            onChange={(e) => setEnv(e.target.value as typeof env)}
            className="h-6 rounded border border-line bg-ink-800 px-1 text-2xs focus:outline-none"
          >
            <option>PROD</option><option>STAGE</option><option>DEV</option>
          </select>

          <span className="text-fgdim">Role:</span>
          <span className="mono-tab rounded border border-line bg-ink-800 px-1.5 py-0.5">{role}</span>
        </div>

        <button
          onClick={() => setCmdOpen(true)}
          className="group flex w-[420px] items-center gap-3 rounded border border-line bg-ink-800 px-2 py-1 text-left text-fgdim hover:border-brand-500/40"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="flex-1 truncate">Search tenants, symbols, tickets, notices, clients, trades…</span>
          <kbd className="rounded border border-line bg-ink-700 px-1 text-2xs">⌘K</kbd>
        </button>

        <div className="flex items-center gap-3">
          <IconBtn title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={toggle}>
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </IconBtn>
          <IconBtn title="Settings" onClick={() => router.push("/config/system")}>
            <Cog className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn title="Support" onClick={() => router.push("/tenants/support")}>
            <LifeBuoy className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn title="Notifications" onClick={() => router.push("/operations/notifications")}>
            <Bell className="h-3.5 w-3.5" />
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-bad" />
          </IconBtn>
          <IconBtn title="Security" onClick={() => router.push("/security/cybersecurity")}>
            <ShieldCheck className="h-3.5 w-3.5 text-good" />
          </IconBtn>

          {/* Profile dropdown */}
          <div ref={profileRef} className="relative">
            <button
              onClick={() => setProfileOpen(!profileOpen)}
              className="flex items-center gap-1 rounded border border-line bg-ink-800 px-1.5 py-1 hover:bg-ink-700"
            >
              <div className="h-4 w-4 rounded-full bg-ink-500 text-center text-2xs font-semibold leading-4 text-fg-1">N</div>
              <span>N. Osei</span>
              <ChevronDown className={cn("h-3 w-3 text-fgdim transition-transform", profileOpen && "rotate-180")} />
            </button>
            {profileOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-48 rounded border border-line bg-ink-800 shadow-xl">
                <div className="border-b border-line px-3 py-2">
                  <div className="text-xs font-semibold">N. Osei</div>
                  <div className="text-2xs text-fgdim">admin@avoracapital.co.in</div>
                  <div className="mt-1 text-2xs text-fgdim">Role: {role}</div>
                </div>
                <ProfileItem icon={User} label="My Account" onClick={() => { setProfileOpen(false); router.push("/security/my-account"); }} />
                <ProfileItem icon={Settings} label="System Config" onClick={() => { setProfileOpen(false); router.push("/config/system"); }} />
                <ProfileItem icon={KeyRound} label="Access Control" onClick={() => { setProfileOpen(false); router.push("/security/access"); }} />
                <div className="border-t border-line">
                  <ProfileItem icon={LogOut} label="Sign Out" onClick={() => { setProfileOpen(false); router.push("/api/auth/signout"); }} danger />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}

function IconBtn({ children, title, onClick }: { children: React.ReactNode; title: string; onClick?: () => void }) {
  return (
    <button title={title} onClick={onClick} className="relative rounded border border-line bg-ink-800 p-1 hover:bg-ink-700 transition-colors">
      {children}
    </button>
  );
}

function ProfileItem({ icon: Icon, label, onClick, danger }: { icon: React.ComponentType<{ className?: string }>; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cn("flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-ink-700", danger && "text-bad")}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
    </button>
  );
}
