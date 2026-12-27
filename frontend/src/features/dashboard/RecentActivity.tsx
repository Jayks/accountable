import { ArrowRight, Mail, NotebookText, Phone } from "lucide-react";
import { Link } from "react-router";

import { formatDateTime } from "../../shared/format";
import { EmptyState } from "../../shared/ui/EmptyState";
import type { TimelineEntry } from "../activities/api";
import activity from "../activities/activities.module.css";
import styles from "./dashboard.module.css";

const ICONS = { note: NotebookText, call: Phone, email: Mail } as const;
const NAMES = { note: "Note", call: "Call", email: "Email" } as const;

/** The latest five activities and stage changes along a horizontal line (R10.6). */
export function RecentActivity({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) return <EmptyState message="Nothing has happened yet." />;
  return (
    <ol className={styles.recent}>
      {entries.map((e) => {
        const Icon = e.kind === "stage_change" ? ArrowRight : ICONS[e.type];
        const text = e.kind === "stage_change" ? e.text : e.description;
        const to = e.deal ? `/deals/${e.deal.id}` : e.contact ? `/contacts/${e.contact.id}` : null;
        return (
          <li key={`${e.kind}-${e.id}`} className={styles.recentEntry}>
            <span
              className={`${activity.icon} ${e.kind === "stage_change" ? activity.stage : activity[e.type]}`}
              style={{ width: 34, height: 34 }}
            >
              <Icon size={16} aria-hidden="true" />
              <span className="sr-only">{e.kind === "stage_change" ? "Stage change" : NAMES[e.type]}</span>
            </span>
            <div className={styles.recentWhen}>{formatDateTime(e.at)}</div>
            <div className={styles.recentText}>{text}</div>
            {e.kind === "stage_change" && e.lost_reason && (
              <div className={styles.recentReason}>Reason: {e.lost_reason}</div>
            )}
            <div className={styles.recentLinks}>
              {to && e.deal ? (
                <Link to={to}>{e.deal.name}</Link>
              ) : to && e.contact ? (
                <Link to={to}>{e.contact.name}</Link>
              ) : null}
              {e.organization && <Link to={`/organizations/${e.organization.id}`}>{e.organization.name}</Link>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
