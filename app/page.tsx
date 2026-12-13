import Link from "next/link";
import { QuickNoteForm } from "@/components/QuickNoteForm";
import { getSiteSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const settings = await getSiteSettings();

  return (
    <section className="view" aria-label="Wincy 个人主页">
      <header className="header">
        <picture>
          <source srcSet="/avatar.webp" type="image/webp" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="avatar"
            src="/avatar.png"
            alt={settings.name}
            width={375}
            height={534}
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className="identity">
          <h1 className="site-name">{settings.name}</h1>
          <div className="meta-line">
            <p className="bio">{settings.bio}</p>
            <p className="location">{settings.location}</p>
          </div>
        </div>
      </header>

      <hr className="divider" />

      <div className="main-grid">
        <section aria-labelledby="heading-now">
          <h2 id="heading-now" className="section-label">
            此刻 / Now
          </h2>
          <div className="now-list">
            {settings.nowLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        </section>

        <section className="right-col" aria-labelledby="heading-index">
          <h2 id="heading-index" className="section-label">
            索引 / Index
          </h2>
          <ul className="index-list">
            <li className="index-item">
              <Link className="index-link" prefetch={false} href="/diary">
                <span>日记本</span>
                <span className="arrow" aria-hidden="true">→</span>
              </Link>
            </li>
            <li className="index-item">
              <Link className="index-link" prefetch={true} href="/fragments">
                <span>碎碎念归档</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
            <li className="index-item">
              <Link className="index-link" prefetch={true} href="/ask">
                <span>匿名提问箱</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
            <li className="index-item">
              <a
                className="index-link"
                href={settings.xUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{settings.xHandle}</span>
                <span className="arrow" aria-hidden="true">
                  →
                </span>
              </a>
            </li>
          </ul>

          <QuickNoteForm />
        </section>
      </div>
    </section>
  );
}
