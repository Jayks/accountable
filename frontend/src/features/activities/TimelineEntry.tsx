import { ArrowRight, Mail, NotebookText, Pencil, Phone, Trash2 } from "lucide-react";
import { Link } from "react-router";

import { formatDate, formatDateTime } from "../../shared/format";
import { IconButton } from "../../shared/ui/Button";
import styles from "./activities.module.css";
import type { ActivityEntry, StageChangeEntry, TimelineEntry as Entry } from "./api";
import { FollowUpCheckbox } from "./FollowUpCheckbox";
import { Badge } from "../../shared/ui/Badge";

const ICONS = { note: NotebookText, call: Phone, email: Mail } as const;
const TYPE_NAMES = { note: "Note", call: "Call", email: "Email" } as const;

type Viewing = { kind: "organizations" | "contacts" | "deals"; id: number };
type Props = {
  entry: Entry;
  viewing: Viewing;
  onEdit: (entry: ActivityEntry) => void;
  onDelete: (entry: ActivityEntry) => void;
};

function Links({ entry, viewing }: { entry: Entry; viewing: Viewing }) {
  const showContact = entry.contact && !(viewing.kind === "contacts" && viewing.id === entry.contact.id);
  const showDeal = entry.deal && !(viewing.kind === "deals" && viewing.id === entry.deal.id);
  return (
    <>
      {showContact && entry.contact && (
        <span>
          with <Link to={`/contacts/${entry.contact.id}`}>{entry.contact.name}</Link>
        </span>
      )}
      {showDeal && entry.deal && (
        <span>
          on <Link to={`/deals/${entry.deal.id}`}>{entry.deal.name}</Link>
        </span>
      )}
    </>
  );
}

function StageChange({ entry, viewing }: { entry: StageChangeEntry; viewing: Viewing }) {
  return (
    <li className={styles.entry}>
      <span className={`${styles.icon} ${styles.stage}`} aria-hidden="true">
        <ArrowRight size={16} />
      </span>
      <div className={styles.body}>
        <div className={styles.text}>{entry.text}</div>
        {entry.lost_reason && <div className={styles.reason}>Reason: {entry.lost_reason}</div>}
        <div className={styles.meta}>
          <span>{formatDateTime(entry.at)}</span>
          <Links entry={entry} viewing={viewing} />
        </div>
      </div>
      <span />
    </li>
  );
}

export function TimelineEntryView({ entry, viewing, onEdit, onDelete }: Props) {
  if (entry.kind === "stage_change") return <StageChange entry={entry} viewing={viewing} />;
  const Icon = ICONS[entry.type];
  return (
    <li className={styles.entry}>
      <span className={`${styles.icon} ${styles[entry.type]}`} title={TYPE_NAMES[entry.type]}>
        <Icon size={16} aria-hidden="true" />
        <span className="sr-only">{TYPE_NAMES[entry.type]}</span>
      </span>
      <div className={styles.body}>
        <div className={styles.text}>{entry.description}</div>
        <div className={styles.meta}>
          <span>{formatDateTime(entry.at)}</span>
          <Links entry={entry} viewing={viewing} />
        </div>
        {entry.follow_up_date && (
          <div className={styles.followUp}>
            <FollowUpCheckbox activityId={entry.id} done={entry.follow_up_done} description={entry.description} />
            <span>Follow up {formatDate(entry.follow_up_date)}</span>
            {entry.overdue && <Badge tone="raspberry">Overdue</Badge>}
          </div>
        )}
      </div>
      <span className={styles.entryActions}>
        <IconButton label="Edit activity" onClick={() => onEdit(entry)}>
          <Pencil size={16} />
        </IconButton>
        <IconButton label="Delete activity" onClick={() => onDelete(entry)}>
          <Trash2 size={16} />
        </IconButton>
      </span>
    </li>
  );
}
