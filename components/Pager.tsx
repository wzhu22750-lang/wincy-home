"use client";

import { useMemo } from "react";
import { Magnetic } from "./Magnetic";

interface PagerProps {
  page: number;
  totalPages: number;
  totalItems: number;
  unitLabel: string;
  ariaLabel: string;
  onPageChange: (nextPage: number) => void;
  mobileOnly?: boolean;
}

function getPageItems(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p++) items.push(p);
  if (end < total - 1) items.push("ellipsis");
  items.push(total);
  return items;
}

export function Pager({
  page,
  totalPages,
  totalItems,
  unitLabel,
  ariaLabel,
  onPageChange,
  mobileOnly = false,
}: PagerProps) {
  const pageItems = useMemo(() => getPageItems(page, totalPages), [page, totalPages]);

  if (totalPages <= 1) return null;

  return (
    <nav
      className={mobileOnly ? "fragment-pager fragment-pager-mobile-only" : "fragment-pager"}
      aria-label={ariaLabel}
    >
      {/* Desktop numeric pagination */}
      <div className="pager-desktop">
        <Magnetic strength={4}>
          <button
            type="button"
            className="pager-btn"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="上一页"
          >
            ←
          </button>
        </Magnetic>
        <div className="pager-numbers">
          {pageItems.map((item, idx) =>
            item === "ellipsis" ? (
              <span key={`e-${idx}`} className="pager-ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={item === page ? "pager-num is-active" : "pager-num"}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
              >
                {item}
              </button>
            ),
          )}
        </div>
        <Magnetic strength={4}>
          <button
            type="button"
            className="pager-btn"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="下一页"
          >
            →
          </button>
        </Magnetic>
      </div>

      {/* Mobile spacious 3-zone pagination with direct page picker */}
      <div className="pager-mobile">
        <div className="pager-mobile-row">
          <button
            type="button"
            className="pager-m-step"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <span aria-hidden="true">←</span>
            <span>上一页</span>
          </button>

          <label className="pager-m-jump" aria-label={`当前第 ${page} 页，共 ${totalPages} 页，点击切换页码`}>
            <span className="pager-m-jump-label">
              {page} / {totalPages}
              <span className="pager-m-caret" aria-hidden="true">
                ▾
              </span>
            </span>
            <select
              className="pager-m-select"
              value={page}
              onChange={(e) => onPageChange(Number(e.target.value))}
            >
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <option key={p} value={p}>
                  第 {p} 页
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="pager-m-step pager-m-step-next"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            <span>下一页</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="pager-mobile-meta">
          共 {totalItems} {unitLabel}
        </div>
      </div>
    </nav>
  );
}
