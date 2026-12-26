import { format } from "date-fns";

import { ErrorPanel } from "../../shared/ui/EmptyState";
import { Panel } from "../../shared/ui/PageTitle";
import { Skeleton } from "../../shared/ui/Skeleton";
import { useDashboard } from "./api";
import { Funnel } from "./charts/Funnel";
import { RevenueLine } from "./charts/RevenueLine";
import { WonLostBars } from "./charts/WonLostBars";
import styles from "./dashboard.module.css";
import { FollowUps } from "./FollowUps";
import { HeadlineTiles } from "./HeadlineTiles";
import { headline } from "./headline";
import { RecentActivity } from "./RecentActivity";

export function DashboardPage() {
  const query = useDashboard();
  const data = query.data;
  const now = new Date();

  if (query.isError) {
    return (
      <div className="page">
        <h1 className="sr-only">Dashboard</h1>
        <ErrorPanel message="The dashboard couldn't load." onRetry={() => void query.refetch()} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="page" role="status" aria-label="Loading">
        <h1 className="sr-only">Dashboard</h1>
        <Skeleton width={420} height={14} />
        <Skeleton width={780} height={44} style={{ margin: "16px 0 28px" }} />
        <div className={styles.tiles}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={130} style={{ borderRadius: 16 }} />)}</div>
      </div>
    );
  }
  return (
    <div className="page">
      <div className={styles.eyebrow}>{format(now, "EEEE, MMMM d")}</div>
      <h1 className={styles.headline}>{headline(data, now)}</h1>
      <HeadlineTiles data={data} />
      <Panel className={styles.block}>
        <h2 className={styles.panelTitle}>Revenue won, last 12 months</h2>
        <RevenueLine months={data.months} />
      </Panel>
      <div className={styles.three}>
        <Panel>
          <h2 className={styles.panelTitle}>Pipeline by stage</h2>
          <Funnel funnel={data.funnel} />
        </Panel>
        <Panel>
          <h2 className={styles.panelTitle}>Deals won and lost</h2>
          <WonLostBars months={data.months} />
        </Panel>
        <Panel>
          <h2 className={styles.panelTitle}>Follow-ups</h2>
          <FollowUps items={data.follow_ups} />
        </Panel>
      </div>
      <Panel className={styles.block}>
        <h2 className={styles.panelTitle}>Recent activity</h2>
        <RecentActivity entries={data.recent} />
      </Panel>
    </div>
  );
}
