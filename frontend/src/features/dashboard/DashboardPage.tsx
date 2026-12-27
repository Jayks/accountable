import { format } from "date-fns";
import type { ReactNode } from "react";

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
import { headlineParts } from "./headline";
import { RecentActivity } from "./RecentActivity";

function Headline({ parts: [before, change, after] }: { parts: [string, string, string] }) {
  return (
    <h1 className={styles.headline}>
      {before}
      {change && <em className={styles.change}>{change}</em>}
      {after}
    </h1>
  );
}

function PanelHead({ title, hint, children }: { title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className={styles.panelHead}>
      <h2 className={styles.panelTitle}>{title}</h2>
      {children}
      {hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}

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
        <div className={styles.tiles}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={130} style={{ borderRadius: 16 }} />
          ))}
        </div>
      </div>
    );
  }
  const overdueCount = data.follow_ups.filter((f) => f.overdue).length;
  return (
    <div className="page">
      <div className={styles.eyebrow}>{format(now, "EEEE, MMMM d")}</div>
      <Headline parts={headlineParts(data, now)} />
      <HeadlineTiles data={data} />
      <Panel className={styles.block}>
        <PanelHead title="Revenue won, last 12 months" hint="This month to date is shown hollow" />
        <RevenueLine months={data.months} />
      </Panel>
      <div className={styles.three}>
        <Panel>
          <PanelHead title="Pipeline by stage" hint="Value reaching each stage" />
          <Funnel funnel={data.funnel} />
        </Panel>
        <Panel>
          <PanelHead title="Deals won and lost" />
          <WonLostBars months={data.months} />
        </Panel>
        <Panel>
          <PanelHead title="Follow-ups" hint={overdueCount > 0 ? `${overdueCount} overdue` : undefined} />
          <FollowUps items={data.follow_ups} />
        </Panel>
      </div>
      <Panel className={styles.block}>
        <PanelHead title="Recent activity" hint="Newest first" />
        <RecentActivity entries={data.recent} />
      </Panel>
    </div>
  );
}
