import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Parallax } from "@/components/motion/Parallax";
import { BRAND, CONTACT_EMAIL } from "@/lib/brand";
import styles from "./textPage.module.css";

export type TextPageProps = {
  title: string;
  /** One sentence. Also what a search engine and a shared link show. */
  lead: string;
  /** "30 December 2026" */
  changed: string;
  /** `more` stands under the paragraphs, for example a table. */
  sections: readonly { id: string; title: string; paragraphs: readonly ReactNode[]; more?: ReactNode }[];
};

export const textPageMetadata = (path: `/${string}`, { title, lead }: Pick<TextPageProps, "title" | "lead">): Metadata => ({
  title,
  description: lead,
  alternates: { canonical: path },
  openGraph: { type: "website", url: path, siteName: BRAND, title: `${title} | ${BRAND}`, description: lead },
});

/** A public page of plain text: one long sheet with the names of its sections beside it. */
export function TextPage({ title, lead, changed, sections }: TextPageProps) {
  return (
    <main id="main" tabIndex={-1} className={styles.page}>
      {/* The page's name, so large that the sheet lies over its foot. */}
      <Parallax scroll={26} cursor={10} className={styles.name}>
        <h1 className="enter-settle">{title}</h1>
      </Parallax>
      <div className={`${styles.sheet} mat-card raise-l`}>
        <div className={styles.head}>
          <p className={styles.lead}>{lead}</p>
          <p className={styles.changed}>Last changed: {changed}</p>
        </div>
        <nav aria-label="On this page" className={styles.contents}>
          <ul>
            {sections.map(({ id, title: name }) => (
              <li key={id}>
                <a href={`#${id}`}>{name}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.text}>
          {sections.map(({ id, title: name, paragraphs, more }) => (
            <section key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-title`}>
              <h2 id={`${id}-title`}>{name}</h2>
              {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
              {more}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

export function ContactLink() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="link">
      {CONTACT_EMAIL}
    </a>
  );
}
