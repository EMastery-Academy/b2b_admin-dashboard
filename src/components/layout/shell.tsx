import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useMatches, useNavigate } from "react-router-dom";

import { activeItem, navigation, type NavModule } from "@/config/navigation";
import { cn } from "@/lib/cn";
import { can } from "@/lib/backend/capabilities";
import { useAuth } from "@/lib/auth/store";
import { translate, useLang, useLangStore, useT } from "@/lib/i18n";
import { MenuIcon } from "@/components/icons/animated";
import { Icon } from "@/components/ui/icon";
import { Empty, IconButton } from "@/components/ui/kit";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const COLLAPSED_KEY = "b2b-admin.sidebarCollapsed";

/** Modules → sections → items the signed-in admin can open. */
function useVisibleNav(): NavModule[] {
  const kind = useAuth((state) => state.kind);
  const scopes = useAuth((state) => state.admin?.scopes);
  return useMemo(
    () =>
      navigation
        .map((module) => ({
          ...module,
          sections: module.sections
            .map((section) => ({ ...section, items: section.items.filter((item) => can(kind, scopes, item.capability)) }))
            .filter((section) => section.items.length),
        }))
        .filter((module) => module.sections.length),
    [kind, scopes],
  );
}

export function firstAllowedHref(nav: NavModule[]): string | undefined {
  return nav[0]?.sections[0]?.items[0]?.href;
}

export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const lang = useLang();
  const admin = useAuth((state) => state.admin);
  const kind = useAuth((state) => state.kind);
  const logout = useAuth((state) => state.logout);
  const nav = useVisibleNav();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === "1");
  const [navOpen, setNavOpen] = useState(false);
  const wide = useMatches().some((match) => (match.handle as { wide?: boolean } | undefined)?.wide);

  useEffect(() => localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"), [collapsed]);

  const active = activeItem(location.pathname);
  const activeModule = nav.find((module) => module.id === active?.module.id) ?? nav[0];
  const allowed = !active || can(kind, admin?.scopes, active.capability);

  return (
    <div className={cn("ma-shell", wide && "is-studio", collapsed && "is-sidebar-collapsed", navOpen && "is-nav-open")}>
      <div className="ma-nav-drawer">
        <nav className="ma-rail" aria-label={t("الأقسام", "Sections")}>
          <Link className="ma-rail__logo" to="/" aria-label={t("ماستري للأعمال", "Mastery Business")}>
            <svg className="ma-logo" width="44" height="19" aria-hidden="true">
              <use href="#ma-mark" />
            </svg>
          </Link>
          {nav.map((module) => (
            <Link
              key={module.id}
              className="ma-rail__item"
              to={module.sections[0].items[0].href}
              onClick={() => {
                setCollapsed(false);
                setNavOpen(false);
              }}
              aria-current={module.id === activeModule?.id ? "true" : undefined}
            >
              <Icon name={module.icon} />
              <span>{translate(lang, module.title.ar, module.title.en)}</span>
            </Link>
          ))}
          <span className="ma-rail__spacer" />
        </nav>

        <nav id="admin-sidebar" className="ma-sidebar" aria-label={activeModule ? translate(lang, activeModule.title.ar, activeModule.title.en) : undefined}>
          {activeModule ? (
            <>
              <div className="ma-sidebar__head">
                <h2 className="ma-sidebar__title">{translate(lang, activeModule.title.ar, activeModule.title.en)}</h2>
                <IconButton icon="panel" dirIcon label={t("طيّ القائمة الجانبية", "Collapse sidebar")} onClick={() => setCollapsed(true)} />
              </div>
              <div className="ma-sidebar__nav">
                {activeModule.sections.map((section) => (
                  <div className="ma-sidebar__section" key={section.title.en}>
                    <div className="ma-sidebar__section-btn" aria-expanded="true">
                      <Icon name="chevron" />
                      {translate(lang, section.title.ar, section.title.en)}
                    </div>
                    <ul className="ma-sidebar__list">
                      {section.items.map((item) => (
                        <li key={item.href} className="ma-sidebar__item">
                          <div className="ma-sidebar__row">
                            <NavLink
                              to={item.href}
                              className={() => cn("ma-sidebar__link", active?.href === item.href && "is-active")}
                              onClick={() => setNavOpen(false)}
                            >
                              <span>{translate(lang, item.title.ar, item.title.en)}</span>
                            </NavLink>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </nav>
      </div>

      <div className="ma-scrim" onClick={() => setNavOpen(false)} />

      <div className="ma-main">
        <header className="ma-topbar">
          <span className="ma-topbar__mobile">
            <IconButton iconNode={<MenuIcon size={22} />} label={t("فتح القائمة", "Open menu")} onClick={() => setNavOpen(true)} />
          </span>
          {wide ? null : (
            <IconButton
              className="ma-topbar__sidebar"
              icon="panel"
              dirIcon
              label={collapsed ? t("توسيع القائمة الجانبية", "Expand sidebar") : t("طيّ القائمة الجانبية", "Collapse sidebar")}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            />
          )}
          <nav className="ma-topbar__crumbs ma-breadcrumbs" aria-label={t("مسار التنقل", "Breadcrumb")}>
            <ol>
              {active ? (
                <>
                  <li>
                    <span>{translate(lang, active.module.title.ar, active.module.title.en)}</span>
                  </li>
                  <li>
                    <Icon name="chevronEnd" className="ma-icon-dir" />
                    {location.pathname === active.href ? (
                      <span aria-current="page">{translate(lang, active.title.ar, active.title.en)}</span>
                    ) : (
                      <Link to={active.href}>{translate(lang, active.title.ar, active.title.en)}</Link>
                    )}
                  </li>
                </>
              ) : null}
            </ol>
          </nav>
          <div className="ma-topbar__actions">
            {kind === "b2b" ? <span className="ma-tag">b2b_backend</span> : null}
            <LangToggle />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="ma-btn ma-btn--bare ma-btn--icon" aria-label={t("الحساب", "Account")}>
                  <Icon name="user" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{admin?.full_name || admin?.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    await logout();
                    navigate("/login", { replace: true });
                  }}
                >
                  <Icon name="logout" />
                  {t("تسجيل الخروج", "Sign out")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main id="main" className={cn("ma-content", wide && "ma-content--wide")} tabIndex={-1}>
          {allowed ? <Outlet /> : <Empty icon="shield" text={t("لا تملك صلاحية فتح هذه الصفحة.", "You do not have permission to open this page.")} />}
        </main>
      </div>
    </div>
  );
}

function LangToggle() {
  const lang = useLang();
  const setLang = useLangStore((state) => state.setLang);
  return (
    <button type="button" className="ma-btn ma-btn--bare ma-btn--sm" onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label="Language">
      {lang === "ar" ? "EN" : "ع"}
    </button>
  );
}

export { useVisibleNav };
