"use client";

import Link from "next/link";
import type { ReactNode, RefObject } from "react";
import type { SiteSettings } from "@/lib/types";
import { Magnetic } from "./Magnetic";
import { MorphAvatar, MorphName } from "./MorphAvatar";
import styles from "./SplitPageShell.module.css";

export type ActiveNavKey = "diary" | "fragments" | "ask";

interface SplitPageShellProps {
  activeNav: ActiveNavKey;
  subtitlePrefix: string;
  settings: SiteSettings;
  backLink?: ReactNode;
  mobileBackLink?: ReactNode;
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
  mobileBackLink,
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

  const navItems: Array<{ key: ActiveNavKey; label: string; shortLabel: string; href: string }> = [
    { key: "diary", label: "日记本", shortLabel: "日记", href: "/diary" },
    { key: "fragments", label: "碎碎念归档", shortLabel: "碎碎念", href: "/fragments" },
    { key: "ask", label: "匿名提问箱", shortLabel: "提问", href: "/ask" },
  ];

  return (
    <div className={`split-page ${styles.wrapper}`} aria-label={ariaLabel}>
      <div className={styles.layout}>
        {/* Left column: fixed header/filter + independent scrollable content */}
        <div className={styles.main}>
          <div className={styles.mainFixed}>
            <div className={styles.topBar}>
              <Magnetic strength={4}>
                {backLink ?? (
                  <Link className={styles.backHome} href="/" prefetch={true}>
                    ← 返回主页 / Home
                  </Link>
                )}
              </Magnetic>
              {topRight ? (
                <div className={styles.topRight}>
                  <Magnetic strength={4}>{topRight}</Magnetic>
                </div>
              ) : null}
            </div>

            <header className={styles.header}>
              <MorphAvatar className={styles.avatar} alt={settings.name} />
              <div className={styles.identity}>
                <MorphName className={styles.siteName}>{settings.name}</MorphName>
                <p className={styles.subtitle}>{subtitle}</p>
              </div>
            </header>

            <hr className={styles.divider} />

            {/* Mobile-only minimal top bar + compact identity (avatar & bio) */}
            <div className={styles.mobileHeader}>
              <div className={styles.mobileHeaderRow}>
                <div className={styles.mobileBack}>
                  {mobileBackLink ?? backLink ?? (
                    <Link className={styles.mobileHomeLink} href="/" prefetch={true}>
                      <span aria-hidden="true">←</span>
                      <span>主页</span>
                    </Link>
                  )}
                </div>
                {topRight ? (
                  <div className={styles.mobileTopRight}>{topRight}</div>
                ) : (
                  <span className={styles.mobilePageTitle}>
                    {navItems.find((i) => i.key === activeNav)?.label}
                  </span>
                )}
              </div>
              <div className={styles.mobileIdentity}>
                <MorphAvatar className={styles.mobileAvatar} alt={settings.name} />
                <div className={styles.mobileIdentityText}>
                  <MorphName as="span" className={styles.mobileSiteName}>
                    {settings.name}
                  </MorphName>
                  {settings.bio ? (
                    <span className={styles.mobileBio}>{settings.bio}</span>
                  ) : null}
                </div>
              </div>
            </div>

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

          {/* Mobile-only bottom cross-section nav + back to top */}
          <nav className={styles.mobileFooterNav} aria-label="栏目切换">
            <div className={styles.mobileFooterLinks}>
              <Link className={styles.mobileFooterLink} href="/" prefetch={true}>
                主页
              </Link>
              {navItems.map((item) => {
                const isCurrent = item.key === activeNav;
                return isCurrent ? (
                  <span
                    key={item.key}
                    className={`${styles.mobileFooterLink} ${styles.mobileFooterLinkCurrent}`}
                    aria-current="page"
                  >
                    {item.shortLabel}
                  </span>
                ) : (
                  <Link
                    key={item.key}
                    className={styles.mobileFooterLink}
                    href={item.href}
                    prefetch={true}
                  >
                    {item.shortLabel}
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              className={styles.mobileBackTop}
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="回到顶部"
            >
              ↑ 顶部
            </button>
          </nav>

          {sidebarBottom}
        </aside>
      </div>
    </div>
  );
}
