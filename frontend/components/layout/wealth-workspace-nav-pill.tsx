"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { WealthWorkspaceNavIcon } from "@/components/layout/wealth-workspace-nav-icon";

type WealthWorkspaceNavPillProps = {
  collapsed: boolean;
  isActive: boolean;
  onNavigate?: () => void;
};

export function WealthWorkspaceNavPill({ collapsed, isActive, onNavigate }: WealthWorkspaceNavPillProps) {
  return (
    <div className="terminal-nav-wealth-module">
      <Link
        aria-current={isActive ? "page" : undefined}
        aria-label="Open Wealth Workspace"
        className={isActive ? "wealth-workspace-nav-tile is-active" : "wealth-workspace-nav-tile"}
        data-guide="nav-wealth-workspace"
        href="/wealth"
        onNavigate={onNavigate}
        title={collapsed ? "Wealth Workspace" : undefined}
      >
        <span className="wealth-workspace-nav-tile-icon-wrap">
          <span className="wealth-workspace-nav-tile-icon-plaque">
            <WealthWorkspaceNavIcon className="wealth-workspace-nav-tile-icon" />
          </span>
        </span>
        <span className="wealth-workspace-nav-compact-label">Wealth</span>
        <span className="wealth-workspace-nav-tile-body">
          <span className="wealth-workspace-nav-tile-title">Wealth Workspace</span>
          <span className="wealth-workspace-nav-tile-subtitle">Goals • Income • Future</span>
          <span className="wealth-workspace-nav-tile-action">
            <span>Open workspace</span>
            <ChevronRight aria-hidden="true" className="wealth-workspace-nav-tile-chevron" size={13} strokeWidth={2.25} />
          </span>
        </span>
      </Link>
    </div>
  );
}
