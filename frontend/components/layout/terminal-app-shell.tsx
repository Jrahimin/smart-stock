"use client";

import { ChevronsLeft, ChevronsRight, LogIn, LogOut, User } from "lucide-react";
import Image from "next/image";
import { StockWealthLockup } from "@/components/layout/stockwealth-lockup";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { GlobalCommandPalette } from "@/components/command/global-command-palette";
import { MobileAppHeader } from "@/components/layout/mobile-app-header";
import { MobileNavigationDrawer } from "@/components/layout/mobile-navigation-drawer";
import { SidebarThemeToggle } from "@/components/layout/sidebar-theme-toggle";
import { TerminalSidebarNav } from "@/components/layout/terminal-sidebar-nav";
import { useAuth } from "@/features/auth/context/auth-context";
import privacyStyles from "@/features/privacy/privacy.module.css";
import { readGuidePreference, writeGuidePreference } from "@/features/guide/lib/guide-preference-storage";
import { DASHBOARD_GUIDE_OPEN_EVENT } from "@/features/guide/components/dashboard-guide-launcher";
import { DASHBOARD_GUIDE_TITLE_ID, DashboardSidebarGuide } from "@/features/guide/components/dashboard-sidebar-guide";
import { isDashboardGuideRoute, isTaxPlannerGuideRoute, isWealthOverviewGuideRoute } from "@/features/guide/lib/guide-route";
import { useWorkspaceStore } from "@/stores/use-workspace-store";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

type TerminalAppShellProps = {
  children: ReactNode;
  dashboardLocale?: AppLocale;
};

const MOBILE_VIEWPORT = "(max-width: 1023px)";

function subscribeToMobileViewport(update: () => void) {
  const viewport = window.matchMedia(MOBILE_VIEWPORT);
  viewport.addEventListener("change", update);
  return () => viewport.removeEventListener("change", update);
}

const getMobileViewport = () => window.matchMedia(MOBILE_VIEWPORT).matches;
const getServerMobileViewport = () => false;

export function TerminalAppShell({ children, dashboardLocale = DEFAULT_LOCALE }: TerminalAppShellProps) {
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const sidebarCollapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const collapseSidebar = useWorkspaceStore((state) => state.collapseSidebar);
  const toggleSidebar = useWorkspaceStore((state) => state.toggleSidebar);
  const theme = useWorkspaceStore((state) => state.theme);
  const [storeHydrated, setStoreHydrated] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [guide, setGuide] = useState<"dashboard" | "menu" | null>(null);
  const [guideRun, setGuideRun] = useState(0);
  const isMobile = useSyncExternalStore(subscribeToMobileViewport, getMobileViewport, getServerMobileViewport);
  const startingScroll = useRef(0);
  const restoreFrame = useRef(0);
  const guideLauncherRef = useRef<HTMLElement | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const [isSidebarHoverExpanded, setSidebarHoverExpanded] = useState(false);
  const sidebarHoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueSidebarHover = (expanded: boolean) => {
    if (sidebarHoverTimer.current) clearTimeout(sidebarHoverTimer.current);
    sidebarHoverTimer.current = setTimeout(() => setSidebarHoverExpanded(expanded), expanded ? 60 : 80);
  };
  useEffect(() => () => {
    if (sidebarHoverTimer.current) clearTimeout(sidebarHoverTimer.current);
  }, []);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setStoreHydrated(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = dashboardLocale;
  }, [dashboardLocale]);

  useLayoutEffect(() => {
    cancelAnimationFrame(restoreFrame.current);
    setMobileNavOpen(false);
    setGuide(null);
  }, [pathname]);

  const dashboard = isDashboardGuideRoute(pathname);
  const activeGuide = dashboard ? guide : null;
  const guideInDrawer = Boolean(isMobile && activeGuide === "menu");
  const isSidebarCollapsed = (storeHydrated ? sidebarCollapsed : true) && !isSidebarHoverExpanded && activeGuide !== "menu";
  const isMobileNavigationOpen = isMobile && (mobileNavOpen || guideInDrawer);
  const mobileGuideLauncher = dashboard ? "dashboard" : isWealthOverviewGuideRoute(pathname) ? "wealth" : isTaxPlannerGuideRoute(pathname) ? "tax-planner" : null;

  const handleMobileNavClose = useCallback(() => {
    setMobileNavOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (!dashboard) return;
    const openGuide = (event: Event) => {
      const launcher = (event as CustomEvent<HTMLElement>).detail;
      guideLauncherRef.current = launcher instanceof HTMLElement ? launcher : null;
      if (sidebarHoverTimer.current) clearTimeout(sidebarHoverTimer.current);
      setSidebarHoverExpanded(false);
      cancelAnimationFrame(restoreFrame.current);
      startingScroll.current = window.scrollY;
      setGuideRun(run => run + 1);
      setGuide("dashboard");
    };
    window.addEventListener(DASHBOARD_GUIDE_OPEN_EVENT, openGuide);
    return () => window.removeEventListener(DASHBOARD_GUIDE_OPEN_EVENT, openGuide);
  }, [dashboard]);

  const closeGuide = useCallback((completed = false) => {
    const scope = isMobile ? { surface: "mobile" as const, version: 1 } : { surface: "desktop" as const, version: 2 };
    const previous = readGuidePreference(scope);
    if (previous?.status !== "dismissed" && (completed || previous?.status !== "completed")) {
      writeGuidePreference(scope, { status: completed ? "completed" : "skipped", suppressContextualPrompts: previous?.suppressContextualPrompts ?? false });
    }
    setGuide(null);
    restoreFrame.current = requestAnimationFrame(() => {
      window.scrollTo({ top: startingScroll.current, behavior: "instant" });
      if (window.matchMedia(MOBILE_VIEWPORT).matches && mobileNavOpen) {
        document.querySelector<HTMLElement>(".mobile-nav-drawer-close")?.focus({ preventScroll: true });
        return;
      }
      const visible = (element: HTMLElement | null) => Boolean(element?.getClientRects().length);
      const original = guideLauncherRef.current;
      const launcher = visible(original) ? original : Array.from(
        document.querySelectorAll<HTMLElement>("[data-dashboard-guide-launcher]"),
      ).find(visible);
      launcher?.focus({ preventScroll: true });
    });
  }, [isMobile, mobileNavOpen]);

  useEffect(() => {
    if (!activeGuide) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        closeGuide();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeGuide, closeGuide]);

  function endGuideForNavigation() {
    setGuide(null);
    handleMobileNavClose();
  }

  function handleMenuDestination(href: string) {
    if (!activeGuide) handleMobileNavClose();
    else if (href === pathname) closeGuide();
    else endGuideForNavigation();
  }

  const guideCard = activeGuide ? (
    <DashboardSidebarGuide
      onNavigate={endGuideForNavigation}
      locale={dashboardLocale}
      mobile={isMobile}
      key={guideRun + activeGuide}
      onClose={() => closeGuide()}
      onFinish={() => closeGuide(true)}
      onNext={() => setGuide("menu")}
      step={activeGuide}
    />
  ) : null;

  return (
    <div data-dashboard-tour={activeGuide ?? undefined} className={`${isSidebarCollapsed ? "terminal-shell terminal-shell-collapsed" : "terminal-shell"}${sidebarCollapsed && isSidebarHoverExpanded && !activeGuide ? " terminal-shell-hover-expanded" : ""}`}>
      <MobileAppHeader
        guideLocale={dashboardLocale}
        inert={guideInDrawer}
        isMenuOpen={isMobileNavigationOpen}
        menuButtonRef={menuButtonRef}
        onMenuToggle={() => setMobileNavOpen((open) => !open)}
        guideLauncher={mobileGuideLauncher}
      />
      <MobileNavigationDrawer
        guide={guideInDrawer ? guideCard : null}
        guideTitleId={guideInDrawer ? DASHBOARD_GUIDE_TITLE_ID : undefined}
        guideStep={guideInDrawer ? "menu" : undefined}
        isOpen={isMobileNavigationOpen}
        menuButtonRef={menuButtonRef}
        onClose={handleMobileNavClose}
        onGuideClose={() => closeGuide()}
        onNavigate={handleMenuDestination}
        storeHydrated={storeHydrated}
      />
      {guideInDrawer ? null : guideCard}
      <aside
        className="terminal-sidebar terminal-sidebar-desktop"
        data-dashboard-guide-active={activeGuide ?? undefined}
        onMouseEnter={() => !activeGuide && queueSidebarHover(true)}
        onMouseLeave={() => !activeGuide && queueSidebarHover(false)}
        ref={sidebarRef}
      >
        <div className="terminal-sidebar-top">
          <Link aria-label="StockWealth BD" className="terminal-brand" href="/" onNavigate={activeGuide ? () => closeGuide() : undefined}>
            <StockWealthLockup className="terminal-brand-wide" decorative />
            <Image
              alt=""
              aria-hidden="true"
              className="terminal-brand-icon"
              height={40}
              src="/dashboard/stockwealth-symbol.webp"
              width={40}
            />
          </Link>
          <button
            aria-label={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="sidebar-toggle-button"
            disabled={Boolean(activeGuide)}
            onClick={() => {
              if (sidebarHoverTimer.current) clearTimeout(sidebarHoverTimer.current);
              if (isSidebarCollapsed) {
                toggleSidebar();
                return;
              }

              collapseSidebar();
              setSidebarHoverExpanded(false);
            }}
            type="button"
          >
            {isSidebarCollapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
          </button>
        </div>
        <div className="terminal-sidebar-primary">
          <TerminalSidebarNav
            collapsed={isSidebarCollapsed}
            pathname={pathname}
            onNavigate={activeGuide ? handleMenuDestination : undefined}
          />
        </div>
        <div aria-hidden="true" className="terminal-sidebar-spacer" />
        <div className="terminal-sidebar-utilities">
          <SidebarThemeToggle collapsed={isSidebarCollapsed} ready={storeHydrated} />
          <div className="terminal-sidebar-footer">
          {!storeHydrated || isLoading ? null : isAuthenticated && user ? (
            <>
              <Link
                aria-current={pathname === "/profile" ? "page" : undefined}
                className={`terminal-user-chip ${pathname === "/profile" ? "is-active" : ""}`}
                href="/profile"
                title="Open profile"
              >
                {user.profile_pic_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="" className="terminal-user-avatar" src={user.profile_pic_url} />
                ) : (
                  <User aria-hidden="true" size={18} />
                )}
                {!isSidebarCollapsed ? <span className="terminal-user-name">{user.display_name}</span> : null}
              </Link>
              <button
                className="terminal-auth-button terminal-logout-button"
                onClick={() => void logout()}
                title="Sign out"
                type="button"
              >
                <LogOut aria-hidden="true" size={18} />
                {!isSidebarCollapsed ? <span>Logout</span> : null}
              </button>
            </>
          ) : storeHydrated ? (
            <Link className="terminal-auth-button terminal-login-button" href="/login" title="Sign in">
              <LogIn aria-hidden="true" size={18} />
              {!isSidebarCollapsed ? <span>Login</span> : null}
            </Link>
          ) : null}
          </div>
        </div>
      </aside>
      <main className="terminal-main" inert={guideInDrawer} onClick={activeGuide === "dashboard" ? event => {
        const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
        if (link instanceof HTMLAnchorElement && link.origin === location.origin && link.pathname !== pathname &&
          !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && !link.target) endGuideForNavigation();
      } : undefined}>
        {children}
        {pathname === "/privacy" ? null : <footer className={privacyStyles.footer}><Link href="/privacy">Privacy policy</Link></footer>}
      </main>
      <GlobalCommandPalette />
    </div>
  );
}
