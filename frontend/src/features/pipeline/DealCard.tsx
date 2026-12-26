import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Link, useNavigate } from "react-router";

import { compactMoney, initials, shortDate } from "../../shared/format";
import { LateBadge } from "../deals/LateBadge";
import { BY_KEY } from "../deals/stages";
import type { Deal } from "../deals/api";
import styles from "./pipeline.module.css";

export function CardBody({ deal }: { deal: Deal }) {
  const stage = BY_KEY[deal.stage];
  return (
    <>
      <div className={styles.cardTop}>
        <Link to={`/deals/${deal.id}`} className={styles.cardName}>
          {deal.name}
        </Link>
        <span className={`mono ${styles.cardValue}`}>{compactMoney(deal.value)}</span>
      </div>
      <div className={styles.cardOrg}>{deal.organization_name ?? "No organization"}</div>
      <div className={styles.cardBottom}>
        <span className={styles.avatar} title={deal.contact_name ?? "No main contact"}>
          {initials(deal.contact_name)}
        </span>
        {stage.isOpen && (
          <span className={styles.probability}>
            <span className={styles.track} aria-hidden="true">
              <span style={{ width: `${deal.probability}%`, background: stage.color }} />
            </span>
            <span className="mono">{deal.probability}%</span>
          </span>
        )}
        <span className={styles.cardDate}>
          {deal.late ? <LateBadge label={`Late · ${shortDate(deal.close_date)}`} /> : <span className="mono">{shortDate(deal.close_date)}</span>}
        </span>
      </div>
      {deal.stage === "lost" && deal.lost_reason && <div className={styles.reason}>Reason: {deal.lost_reason}</div>}
    </>
  );
}

/** A card on the board: draggable, and also a drop target so a drop can say where it lands. */
export function DealCard({ deal }: { deal: Deal }) {
  const navigate = useNavigate();
  const id = `card:${deal.id}`;
  const { attributes, listeners, setNodeRef: dragRef, setActivatorNodeRef, isDragging } = useDraggable({ id, data: { dealId: deal.id } });
  const { setNodeRef: dropRef } = useDroppable({ id, data: { type: "card", stage: deal.stage, dealId: deal.id } });
  return (
    <div
      ref={(node) => {
        dragRef(node);
        dropRef(node);
        // The card itself is the drag handle. Without this, dnd-kit's keyboard sensor takes Enter from
        // the deal-name link inside the card and starts a move instead of opening the deal (R7.2, R12.3).
        setActivatorNodeRef(node);
      }}
      className={`${styles.card} ${isDragging ? styles.ghost : ""}`}
      data-deal-id={deal.id}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) return;
        navigate(`/deals/${deal.id}`);
      }}
      {...attributes}
      {...listeners}
    >
      <CardBody deal={deal} />
    </div>
  );
}
