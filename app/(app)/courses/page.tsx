import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AddCourse } from "@/components/courses/AddCourse";
import { ArchivedCourses } from "@/components/courses/ArchivedCourses";
import { ArchivePocket } from "@/components/courses/ArchivePocket";
import { CourseCards } from "@/components/courses/CourseCards";
import styles from "@/components/courses/courses.module.css";
import { ListHeading } from "@/components/courses/ListHeading";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { requireUser } from "@/lib/auth/require-user";
import { listCourses } from "@/lib/data/courses";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const wantsArchive = async ({ searchParams }: Props): Promise<boolean> => (await searchParams).archived === "1";

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await wantsArchive(props)) ? "Archived courses" : "Courses" };
}

export default async function CoursesPage(props: Props) {
  const { id } = await requireUser();
  const archivedPage = await wantsArchive(props);
  const [active, archived] = await Promise.all([
    archivedPage ? [] : listCourses(id, { archived: false }),
    listCourses(id, { archived: true }),
  ]);

  if (archivedPage) {
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <ListHeading archived />
        </header>
        <Link href="/courses" className={`${styles.back} link`}>
          <ArrowLeft aria-hidden="true" />
          Back to your courses
        </Link>
        {archived.length > 0 ? (
          <ArchivedCourses courses={archived.map(({ course, grade }) => ({ course, grade }))} />
        ) : (
          <Card raise="m" pad="none" className="enter-rise enter-1">
            <EmptyState title="No archived courses.">
              <p>Archive a course when the term ends. Its grades stay here.</p>
            </EmptyState>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <ListHeading archived={false} />
        {active.length > 0 ? <AddCourse /> : null}
      </header>
      {active.length > 0 ? (
        <CourseCards courses={active.map(({ course, grade, attendance }) => ({ course, grade, attendance }))} />
      ) : (
        <Card raise="m" pad="none" stack className="enter-rise enter-1">
          <EmptyState title="No courses yet." actions={<AddCourse />}>
            <p>Add a course to track its grade, attendance and class times.</p>
          </EmptyState>
        </Card>
      )}
      {archived.length > 0 ? <ArchivePocket /> : null}
    </div>
  );
}
