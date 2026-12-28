import styles from "@/components/settings/settings.module.css";
import { Card } from "@/components/ui/Card";
import { Loading, Skeleton } from "@/components/ui/States";

export default function SettingsLoading() {
  return (
    <Loading label="Loading your settings" className={styles.page}>
      <Skeleton className="w-52 text-3xl" />
      <Skeleton shape="block" className={`${styles.names} h-60`} />
      <div className={styles.sections}>
        {[2, 3, 1].map((lines, card) => (
          <Card key={card} pad="none" className={styles.section}>
            <Skeleton className="m-6 w-48 text-xl" />
            <div className={styles.body}>
              {Array.from({ length: lines }, (_, line) => (
                <div key={line} className="py-6">
                  <Skeleton className="w-1/3" />
                  <Skeleton shape="block" className="mt-3 h-12 w-full" />
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </Loading>
  );
}
