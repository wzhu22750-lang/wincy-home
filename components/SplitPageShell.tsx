"use client";

import Link from "next/link";
import type { ReactNode, RefObject } from "react";
import type { SiteSettings } from "@/lib/types";
import styles from "./SplitPageShell.module.css";

export type ActiveNavKey = "diary" | "fragments" | "ask";

interface SplitPageShellProps {
  activeNav: ActiveNavKey;
  subtitlePrefix: string;
  settings: SiteSettings;
  backLink?: ReactNode;
  topRight?: ReactNode;
  fixedTop?: ReactNode;
  mobileTopExtra?: ReactNode;
  children: ReactNode;
  sidebarTop?: ReactNode;
  sidebarBottom?: ReactNode;
  hideSidebarTopOnMobile?: boolean;
  onCurrentNavClick?: () => void;
  scrollRef?: RefObject<HTMLDivElement | null>;
  ariaLabel: string;
}

export function SplitPageShell({
  activeNav,
  subtitlePrefix,
  settings,
  backLink,
  topRight,
  fixedTop,
  mobileTopExtra,
  children,
  sidebarTop,
  sidebarBottom,
  hideSidebarTopOnMobile = false,
  onCurrentNavClick,
  scrollRef,
  ariaLabel,
}: SplitPageShellProps) {
  const subtitle = settings.location
    ? `${subtitlePrefix} — ${settings.location}`
    : subtitlePrefix;

  const navItems: Array<{ key: ActiveNavKey; label: string; href: string }> = [
    { key: "diary", label: "日记本", href: "/diary" },
    { key: "fragments", label: "碎碎念归档", href: "/fragments" },
    { key: "ask", label: "匿名提问箱", href: "/ask" },
  ];

  return (
    <div className={`split-page ${styles.wrapper}`} aria-label={ariaLabel}>
      <div className={styles.layout}>
        {/* Left column: fixed header/filter + independent scrollable content */}
        <div className={styles.main}>
          <div className={styles.mainFixed}>
            <div className={styles.topBar}>
              {backLink ?? (
                <Link className={styles.backHome} href="/" prefetch={true}>
                  ← 返回主页 / Home
                </Link>
              )}
              {topRight ? <div className={styles.topRight}>{topRight}</div> : null}
            </div>

            <header className={styles.header}>
              <picture>
                <source srcSet="/avatar.webp" type="image/webp" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.avatar}
                  src="/avatar.png"
                  alt={settings.name}
                  width={375}
                  height={534}
                />
              </picture>
              <div className={styles.identity}>
                <h1 className={styles.siteName}>{settings.name}</h1>
                <p className={styles.subtitle}>{subtitle}</p>
              </div>
            </header>

            <hr className={styles.divider} />

            {/* Mobile-only quick navigation bar */}
            <nav className={styles.mobileNav} aria-label="站内导航">
              {navItems.map((item) => {
                const isCurrent = item.key === activeNav;
                return isCurrent && onCurrentNavClick ? (
                  <button
                    key={item.key}
                    type="button"
                    className={`${styles.mobileNavLink} ${styles.mobileNavCurrent}`}
                    onClick={onCurrentNavClick}
                  >
                    {item.label}
                  </button>
                ) : (
                  <Link
                    key={item.key}
                    href={item.href}
                    prefetch={true}
                    className={
                      isCurrent
                        ? `${styles.mobileNavLink} ${styles.mobileNavCurrent}`
                        : styles.mobileNavLink
                    }
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <a
                className={styles.mobileNavLink}
                href={settings.xUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                X ↗
              </a>
            </nav>

            {fixedTop}

            {mobileTopExtra ? (
              <div className={styles.mobileTopExtra}>{mobileTopExtra}</div>
            ) : null}
          </div>

          <div ref={scrollRef} className={styles.scrollArea}>
            {children}
          </div>
        </div>

        {/* Right column: fixed navigation sidebar */}
        <aside className={styles.sidebar} aria-label="侧边导航栏">
          {sidebarTop ? (
            <div className={hideSidebarTopOnMobile ? styles.desktopOnly : undefined}>
              {sidebarTop}
              <hr className={styles.sideDivider} />
            </div>
          ) : null}

          <section
            className={`${styles.sideBlock} ${styles.desktopOnly}`}
            aria-labelledby="split-index-heading"
          >
            <h2 id="split-index-heading" className={styles.sideLabel}>
              索引 / Index
            </h2>
            <ul className={styles.sideList}>
              {navItems.map((item) => {
                const isCurrent = item.key === activeNav;
                return (
                  <li key={item.key}>
                    {isCurrent && onCurrentNavClick ? (
                      <button
                        type="button"
                        className={`${styles.sideLink} ${styles.sideLinkCurrent}`}
                        onClick={onCurrentNavClick}
                      >
                        <span>{item.label}</span>
                        <span className={styles.sideArrow} aria-hidden="true">
                          →
                        </span>
                      </button>
                    ) : (
                      <Link
                        className={
                          isCurrent
                            ? `${styles.sideLink} ${styles.sideLinkCurrent}`
                            : styles.sideLink
                        }
                        href={item.href}
                        prefetch={true}
                        aria-current={isCurrent ? "page" : undefined}
                      >
                        <span>{item.label}</span>
                        <span className={styles.sideArrow} aria-hidden="true">
                          →
                        </span>
                      </Link>
                    )}
                  </li>
                );
              })}
              <li>
                <a
                  className={styles.sideLink}
                  href={settings.xUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span>{settings.xHandle}</span>
                  <span className={styles.sideArrow} aria-hidden="true">
                    →
                  </span>
                </a>
              </li>
            </ul>
          </section>

          {sidebarBottom}
        </aside>
      </div>
    </div>
  );
}
