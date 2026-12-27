import { NotebookPen, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useParams } from "react-router";

import { ApiError, recordId } from "../../shared/api";
import { DeleteDialog } from "../../shared/DeleteDialog";
import { formatDate, money } from "../../shared/format";
import { Button } from "../../shared/ui/Button";
import { ErrorPanel } from "../../shared/ui/EmptyState";
import { Panel } from "../../shared/ui/PageTitle";
import {
  DetailPanel,
  DetailRow,
  Fact,
  RecordColumns,
  RecordHeader,
  recordStyles as styles,
} from "../../shared/ui/Record";
import { Skeleton } from "../../shared/ui/Skeleton";
import { ActivityForm } from "../activities/ActivityForm";
import { Timeline } from "../activities/Timeline";
import { ContactLink } from "../contacts/ContactLink";
import { OrgLink } from "../organizations/OrgLink";
import { useDeal, useMoveDeal } from "./api";
import { DealForm } from "./DealForm";
import { LateBadge } from "./LateBadge";
import { LostReasonDialog } from "./LostReasonDialog";
import { StageBadge } from "./StageBadge";
import { STAGES, isOpenStage, type StageKey } from "./stages";

export function DealPage() {
  const param = recordId(useParams().id);
  const id = param ?? 0;
  const navigate = useNavigate();
  const [gone, setGone] = useState(false);
  const deal = useDeal(id, !gone && param !== null);
  const move = useMoveDeal();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState(false);
  const [askLost, setAskLost] = useState(false);

  if (param === null || deal.isError) {
    const missing = param === null || (deal.error instanceof ApiError && deal.error.status === 404);
    return (
      <div className="page">
        <Panel>
          <ErrorPanel
            message={missing ? "That deal doesn't exist." : "This page couldn't load."}
            onRetry={missing ? undefined : () => deal.refetch()}
          />
        </Panel>
      </div>
    );
  }
  if (!deal.data) {
    return (
      <div className="page">
        <Skeleton height={120} style={{ borderRadius: 16 }} />
      </div>
    );
  }
  const d = deal.data;
  const open = isOpenStage(d.stage);

  /** The stage selector changes the stage on the spot, as a drag does: to the top of the new column. */
  const changeStage = (stage: StageKey) => {
    if (stage === d.stage) return;
    if (stage === "lost") setAskLost(true);
    else move.mutate({ id: d.id, stage, index: 0 });
  };

  return (
    <div className="page">
      <RecordHeader
        title={d.name}
        badges={
          <>
            <StageBadge stage={d.stage} />
            {d.late && <LateBadge />}
          </>
        }
        actions={
          <>
            <Button variant="primary" icon={<NotebookPen size={16} />} onClick={() => setLogging(true)}>
              Log activity
            </Button>
            <Button icon={<Pencil size={16} />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button icon={<Trash2 size={16} />} onClick={() => setDeleting(true)}>
              Delete
            </Button>
          </>
        }
        facts={
          <>
            <Fact label="Value">
              <span className="mono">{money(d.value)}</span>
            </Fact>
            <Fact label="Probability">
              <span className="mono">{d.probability}%</span>
            </Fact>
            <Fact label="Expected revenue">
              <span className="mono">{money(d.expected_revenue)}</span>
            </Fact>
            <Fact label={open ? "Expected close" : "Closed"}>
              <span className="mono">{formatDate(d.close_date)}</span>
            </Fact>
            <Fact label="Organization">
              <OrgLink id={d.organization_id} name={d.organization_name} />
            </Fact>
            <Fact label="Main contact">
              <ContactLink id={d.contact_id} name={d.contact_name} />
            </Fact>
          </>
        }
      />
      <RecordColumns
        left={
          <DetailPanel title="Stage">
            <DetailRow label="Stage">
              <select
                className={`select ${styles.stageSelect}`}
                aria-label="Stage"
                value={d.stage}
                disabled={move.isPending}
                onChange={(e) => changeStage(e.target.value as StageKey)}
              >
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </DetailRow>
            {d.stage === "lost" && (
              <DetailRow label="Lost reason">
                {d.lost_reason ?? <span className="muted">No reason given</span>}
              </DetailRow>
            )}
          </DetailPanel>
        }
        right={
          <DetailPanel title="Timeline">
            <Timeline resource="deals" id={id} />
          </DetailPanel>
        }
      />
      <DealForm open={editing} onOpenChange={setEditing} deal={d} />
      <ActivityForm open={logging} onOpenChange={setLogging} from={{ dealId: d.id }} />
      <LostReasonDialog
        open={askLost}
        onCancel={() => setAskLost(false)}
        onConfirm={(reason) => {
          setAskLost(false);
          move.mutate({ id: d.id, stage: "lost", index: 0, lost_reason: reason || undefined });
        }}
      />
      <DeleteDialog
        kind="deal"
        resource="deals"
        record={deleting ? d : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setGone(true);
          flushSync(() => navigate("/deals"));
        }}
      />
    </div>
  );
}
