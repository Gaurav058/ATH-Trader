"use client";
/**
 * /terminal route — full-screen trading terminal.
 *
 * Renders as fullscreen (shell-frame.tsx bypasses UtilityHeader/Sidebar).
 * TerminalLayout composes its own chrome: UtilityHeader, CommandMenu,
 * WorkspaceToolbar, MarketWatch, ChartPanel, BottomTabs, StatusBar, etc.
 */
import { TerminalLayout } from "@/components/workspace/terminal-layout";

export default function Page() {
  return <TerminalLayout />;
}
