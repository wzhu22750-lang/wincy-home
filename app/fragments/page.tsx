import Link from "next/link";
import { getFragments } from "@/lib/data";

export const revalidate = 3600;

export default async function FragmentsPage() {
  const fragments = await getFragments();

  return (
    <section className="view" aria-label="碎碎念归档">
      <div className="subpage">
        <header className="subpage-sticky">
          <div className="subpage-top">
            <Link className="back-btn" prefetch={true} href="/">
              ← 返回
            </Link>
            <h1 className="subpage-title">碎碎念归档</h1>
          </div>
        </header>

        <ul className="fragment-list">
          {fragments.length === 0 ? (
            <li className="admin-empty">暂时还没有记下碎碎念。</li>
          ) : (
            fragments.map((item) => (
              <li key={item.id} className="fragment-item">
                <div className="fragment-head">
                  <span className="fragment-date">
                    {item.dateLabel}
                    {item.tag ? ` · ${item.tag}` : ""}
                  </span>
                  {item.sourceUrl ? (
                    <a
                      className="fragment-source-link"
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      X ↗
                    </a>
                  ) : null}
                </div>
                <p className="fragment-text">{item.content}</p>
              </li>
            ))
          )}
        </ul>
      </div>
    </section>
  );
}
