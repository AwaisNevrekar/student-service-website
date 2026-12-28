import { CATEGORY_WORDS } from "@/components/forms/kinds";
import { AddButton } from "./AddButton";
import { Row } from "./Row";
import { Section, type SectionProps } from "./Section";
import { SectionError } from "./SectionError";
import styles from "./today.module.css";

export async function RecentActivities({ day }: Pick<SectionProps, "day">) {
  const latest = await day.activities;
  if (latest?.length === 0 && (await day.empty)) return null;
  return (
    <Section id="activities" title="Recent activities">
      {!latest ? (
        <SectionError thing="activities" />
      ) : latest.length > 0 ? (
        <ul className={styles.rows}>
          {latest.map(({ id, title, organisation, category }) => (
            <Row
              key={id}
              href={`/activities?activity=${id}`}
              title={title}
              meta={
                <>
                  {organisation ? <span>{organisation}</span> : null}
                  <span>{CATEGORY_WORDS[category]}</span>
                </>
              }
            />
          ))}
        </ul>
      ) : (
        <div className={styles.nothing}>
          <p>Clubs, research and volunteering go here.</p>
          <AddButton kind="activity" size="s" />
        </div>
      )}
    </Section>
  );
}
