import { useState } from "react";
import { Link } from "react-router";

import { formatDate, shortDate } from "../../shared/format";
import { Badge } from "../../shared/ui/Badge";
import { EmptyState } from "../../shared/ui/EmptyState";
import { FollowUpCheckbox } from "../activities/FollowUpCheckbox";
import type { FollowUp } from "./api";
import styles from "./dashboard.module.css";

const SHOWN = 5;

/** "Today", "Tomorrow", or `Dec 19` (the year only when it isn't this one). */
function dueLabel(value: string): string {
  const label = formatDate(value);
  return label.endsWith(`, ${new Date().getFullYear()}`) ? shortDate(value) : label;
}

/** Overdue and upcoming follow-ups: five, then "Show all N" (R10.5, concern 8). */
export function FollowUps({ items }: { items: FollowUp[] }) {
  const [all, setAll] = useState(false);
  if (items.length === 0) return <EmptyState message="No follow-ups waiting." />;
  const shown = all ? items : items.slice(0, SHOWN);
  return (
    <>
      <ul className={styles.followUps}>
        {shown.map((f) => (
          <li key={f.activity_id} className={styles.followUp}>
            <FollowUpCheckbox activityId={f.activity_id} done={false} description={f.description} />
            <div className={styles.followBody}>
              <div className={styles.followText}>{f.description}</div>
              <div className={styles.followMeta}>
                {f.contact && <Link to={`/contacts/${f.contact.id}`}>{f.contact.name}</Link>}
                {f.deal && <Link to={`/deals/${f.deal.id}`}>{f.deal.name}</Link>}
              </div>
            </div>
            <div className={styles.followDate}>
              {f.overdue && <Badge tone="raspberry">Overdue</Badge>}
              <span className={`mono ${f.overdue ? styles.late : ""}`}>{dueLabel(f.date)}</span>
            </div>
          </li>
        ))}
      </ul>
      {items.length > SHOWN && (
        <button type="button" className={styles.linkButton} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}
