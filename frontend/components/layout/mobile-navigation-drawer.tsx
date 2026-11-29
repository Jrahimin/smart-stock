"use client";

import {
  ChevronDown,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { StockWealthLockup } from "@/components/layout/stockwealth-lockup";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";

import {
  MOBILE_NAV_DRAWER_ID,
} from "@/components/layout/mobile-app-header";
import { SidebarThemeToggle } from "@/components/layout/sidebar-theme-toggle";
import { WealthWorkspaceNavPill } from "@/components/layout/wealth-workspace-nav-pill";
import { useAuth } from "@/features/auth/context/auth-context";
import {
  adminNavigationItems,
  isNavigationItemActive,
  marketNavigationItems,
  navigationLabel,
} from "@/lib/navigation/terminal-navigation-config";

type MobileNavigationDrawerProps = {
  locale?: string;
  guide?: ReactNode;
  guideTitleId?: string;
  guideStep?: "menu";
  isOpen: boolean;
  menuButtonRef?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onGuideClose?: () => void;
  onNavigate: (href: string) => void;
  storeHydrated: boolean;
};

const TRADING_WORKSPACE_HREFS = new Set(["/stocks", "/scanner", "/signals", "/portfolio"]);

function renderMarketNavLink(
  item: (typeof marketNavigationItems)[number],
  pathname: string,
  onNavigate: (href: string) => void,
  locale = "en",
) {
  const Icon = item.icon;
  const isActive = isNavigationItemActive(pathname, item.href);

  return (
    <Link
      aria-current={isActive ? "page" : undefined}
      className={isActive ? `mobile-nav-link active terminal-nav-link-${item.tone}` : `mobile-nav-link terminal-nav-link-${item.tone}`}
      data-guide={item.guideId}
      href={item.href}
      key={item.href}
      onNavigate={() => onNavigate(item.href)}
    >
      <Icon aria-hidden="true" className={`terminal-nav-icon terminal-nav-icon-${item.tone}`} size={18} />
      <span>{navigationLabel(item.label, locale)}</span>
    </Link>
  );
}

export function MobileNavigationDrawer({
  locale = "en",
  guide,
  guideStep,
  guideTitleId,
  isOpen,
  menuButtonRef,
  onClose,
  onGuideClose,
  onNavigate,
  storeHydrated,
}: MobileNavigationDrawerProps) {
  const pathname = usePathname();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const isWealthActive = isNavigationItemActive(pathname, "/wealth");
  const isAdminSection = pathname === "/admin" || pathname.startsWith("/admin/");
  const canAccessAdmin =
    mounted && !isLoading && (user?.role === "ADMIN" || user?.role === "SUPER_ADMIN");
  const [opsExpanded, setOpsExpanded] = useState(isAdminSection);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const guideActive = Boolean(guide);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isAdminSection) {
      setOpsExpanded(true);
    }
  }, [isAdminSection]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !guideActive) {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [guideActive, isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || guideActive) return;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (!menuButtonRef?.current?.closest("[inert]")) menuButtonRef?.current?.focus({ preventScroll: true });
    };
  }, [guideActive, isOpen, menuButtonRef]);

  if (!isOpen) {
    return null;
  }

  function keepGuideFocusInDrawer(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:enabled"))
      .filter((element) => element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="mobile-nav-drawer-root">
      <button
        aria-hidden={guideActive || undefined}
        aria-label="Close navigation menu"
        className="mobile-nav-drawer-backdrop"
        onClick={guideActive ? onGuideClose : onClose}
        tabIndex={guideActive ? -1 : undefined}
        type="button"
      />
      <aside
        aria-label={guideTitleId ? undefined : "Navigation menu"}
        aria-labelledby={guideTitleId}
        aria-modal="true"
        className="mobile-nav-drawer-panel"
        data-dashboard-guide-active={guideStep}
        id={MOBILE_NAV_DRAWER_ID}
        onKeyDown={guideActive ? keepGuideFocusInDrawer : undefined}
        role="dialog"
      >
        <header className="mobile-nav-drawer-header">
          <Link className="mobile-nav-drawer-brand" href="/" onNavigate={() => onNavigate("/")}>
            <StockWealthLockup className="sw-mobile-lockup" />
          </Link>
          {guideActive ? null : (
            <button
              ref={closeButtonRef}
              aria-label="Close menu"
              className="mobile-nav-drawer-close"
              onClick={onClose}
              type="button"
            >
              <X size={20} />
            </button>
          )}
        </header>

        <div className="mobile-nav-drawer-body">
          {guide}
          <nav aria-label="Primary navigation" className="mobile-nav-drawer-navigation" data-guide="primary-navigation">
            {canAccessAdmin ? (
              <section className="mobile-nav-drawer-section">
                <p className="mobile-nav-drawer-section-label terminal-nav-section-label-ops">{locale === "bn" ? "পরিচালনা" : "Operations"}</p>
                <div className="terminal-nav-ops-group">
                  <div className="mobile-nav-ops-row">
                    <Link
                      aria-current={isAdminSection ? "page" : undefined}
                      className={isAdminSection ? "mobile-nav-link active terminal-nav-link-ops" : "mobile-nav-link terminal-nav-link-ops"}
                      href="/admin"
                      onNavigate={() => onNavigate("/admin")}
                    >
                      <ShieldCheck aria-hidden="true" className="terminal-nav-icon terminal-nav-icon-blue" size={18} />
                      <span>{locale === "bn" ? "পরিচালনা" : "Operations"}</span>
                    </Link>
                    <button
                      aria-expanded={opsExpanded}
                      aria-label={opsExpanded ? "Collapse operations menu" : "Expand operations menu"}
                      className={`mobile-nav-ops-toggle terminal-nav-ops-toggle ${opsExpanded ? "terminal-nav-ops-toggle-open" : ""}`}
                      onClick={() => setOpsExpanded((current) => !current)}
                      type="button"
                    >
                      <ChevronDown size={16} />
                    </button>
                  </div>
                  {opsExpanded ? (
                    <div className="mobile-nav-sub-list terminal-nav-sub-list">
                      {adminNavigationItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                        return (
                          <Link
                            aria-current={isActive ? "page" : undefined}
                            className={isActive ? "mobile-nav-sub-link active terminal-nav-sub-link" : "mobile-nav-sub-link terminal-nav-sub-link"}
                            href={item.href}
                            key={item.href}
                            onNavigate={() => onNavigate(item.href)}
                          >
                            <Icon aria-hidden="true" size={14} />
                            <span>{navigationLabel(item.label, locale)}</span>
                          </Link>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
                <div aria-hidden="true" className="terminal-nav-divider" />
              </section>
            ) : null}

            <section className="mobile-nav-drawer-section" data-dashboard-guide-group="wealth">
              <p className="mobile-nav-drawer-section-label terminal-nav-section-label-wealth">{locale === "bn" ? "সম্পদ" : "Wealth"}</p>
              <WealthWorkspaceNavPill locale={locale} collapsed={false} isActive={isWealthActive} onNavigate={() => onNavigate("/wealth")} />
              {guideActive && <div data-tour-wealth-artwork="" />}
            </section>

            <section className="mobile-nav-drawer-section" data-dashboard-guide-group="stock">
              <p className="mobile-nav-drawer-section-label terminal-nav-section-label-market">Smart Stock</p>
              {marketNavigationItems
                .filter((item) => !TRADING_WORKSPACE_HREFS.has(item.href))
                .map((item) => renderMarketNavLink(item, pathname, onNavigate, locale))}
              <div className="mobile-nav-trading-workspace-guide" data-guide="trading-workspace">
                {marketNavigationItems
                  .filter((item) => TRADING_WORKSPACE_HREFS.has(item.href))
                  .map((item) => renderMarketNavLink(item, pathname, onNavigate, locale))}
              </div>
            </section>

            <section className="mobile-nav-drawer-section">
              <p className="mobile-nav-drawer-section-label">{locale === "bn" ? "অ্যাকাউন্ট" : "Account"}</p>
              {!storeHydrated || isLoading ? null : isAuthenticated && user ? (
                <>
                  <Link
                    aria-current={pathname === "/profile" ? "page" : undefined}
                    className={pathname === "/profile" ? "mobile-nav-link active" : "mobile-nav-link"}
                    href="/profile"
                    onNavigate={() => onNavigate("/profile")}
                  >
                    {user.profile_pic_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img alt="" className="mobile-nav-user-avatar" src={user.profile_pic_url} />
                    ) : (
                      <User aria-hidden="true" size={18} />
                    )}
                    <span>Profile</span>
                    <span className="mobile-nav-user-name">{user.display_name}</span>
                  </Link>
                  <button
                    className="mobile-nav-link mobile-nav-logout-button"
                    onClick={() => {
                      onNavigate("/login");
                      void logout();
                    }}
                    type="button"
                  >
                    <LogOut aria-hidden="true" size={18} />
                    <span>Logout</span>
                  </button>
                </>
              ) : storeHydrated ? (
                <Link className="mobile-nav-link mobile-nav-login-link" href="/login" onNavigate={() => onNavigate("/login")}>
                  <LogIn aria-hidden="true" size={18} />
                  <span>Login</span>
                </Link>
              ) : null}
            </section>

            <section className="mobile-nav-drawer-section">
              <p className="mobile-nav-drawer-section-label">{locale === "bn" ? "সেটিংস" : "Settings"}</p>
              <SidebarThemeToggle collapsed={false} ready={storeHydrated} />
            </section>
          </nav>
        </div>
      </aside>
    </div>
  );
}
