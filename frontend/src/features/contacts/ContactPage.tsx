import { NotebookPen, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate, useParams } from "react-router";

import { ApiError, recordId } from "../../shared/api";
import { DeleteDialog } from "../../shared/DeleteDialog";
import { mailtoHref, money } from "../../shared/format";
import { Button } from "../../shared/ui/Button";
import { EmptyState, ErrorPanel } from "../../shared/ui/EmptyState";
import { Panel } from "../../shared/ui/PageTitle";
import { DetailPanel, Fact, RecordColumns, RecordHeader, recordStyles as styles } from "../../shared/ui/Record";
import { Skeleton } from "../../shared/ui/Skeleton";
import { ActivityForm } from "../activities/ActivityForm";
import { Timeline } from "../activities/Timeline";
import { LateBadge } from "../deals/LateBadge";
import { StageBadge } from "../deals/StageBadge";
import { OrgLink } from "../organizations/OrgLink";
import { useContact } from "./api";
import { ContactForm } from "./ContactForm";
import { StatusBadge } from "./StatusBadge";

export function ContactPage() {
  const param = recordId(useParams().id);
  const id = param ?? 0;
  const navigate = useNavigate();
  const [gone, setGone] = useState(false);
  const contact = useContact(id, !gone && param !== null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState(false);

  if (param === null || contact.isError) {
    const missing = param === null || (contact.error instanceof ApiError && contact.error.status === 404);
    return (
      <div className="page">
        <Panel>
          <ErrorPanel
            message={missing ? "That contact doesn't exist." : "This page couldn't load."}
            onRetry={missing ? undefined : () => contact.refetch()}
          />
        </Panel>
      </div>
    );
  }
  if (!contact.data) {
    return (
      <div className="page">
        <Skeleton height={120} style={{ borderRadius: 16 }} />
      </div>
    );
  }
  const c = contact.data;

  return (
    <div className="page">
      <RecordHeader
        title={c.name}
        badges={<StatusBadge status={c.status} />}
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
            <Fact label="Organization">
              <OrgLink id={c.organization_id} name={c.organization_name} />
            </Fact>
            <Fact label="Job title">{c.job_title ?? <span className="muted">Not set</span>}</Fact>
            <Fact label="Email">
              {c.email ? <a href={mailtoHref(c.email)}>{c.email}</a> : <span className="muted">No email</span>}
            </Fact>
            <Fact label="Phone">
              {c.phone ? <span className="mono">{c.phone}</span> : <span className="muted">Not set</span>}
            </Fact>
          </>
        }
      />
      <RecordColumns
        left={
          <DetailPanel title={`Deals (${c.deals.length})`}>
            {c.deals.length === 0 ? (
              <EmptyState message="Not the main contact on any deal." />
            ) : (
              <ul className={styles.list}>
                {c.deals.map((d) => (
                  <li key={d.id}>
                    <span className={styles.itemMain}>
                      <Link to={`/deals/${d.id}`}>{d.name}</Link>
                      <span className={styles.itemSub}>{d.organization_name ?? "No organization"}</span>
                    </span>
                    <span className={styles.itemEnd}>
                      {d.late && <LateBadge />}
                      <span className="mono">{money(d.value)}</span>
                      <StageBadge stage={d.stage} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </DetailPanel>
        }
        right={
          <DetailPanel title="Timeline">
            <Timeline resource="contacts" id={id} />
          </DetailPanel>
        }
      />
      <ContactForm open={editing} onOpenChange={setEditing} contact={c} />
      <ActivityForm open={logging} onOpenChange={setLogging} from={{ contactId: c.id }} />
      <DeleteDialog
        kind="contact"
        resource="contacts"
        record={deleting ? c : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setGone(true);
          flushSync(() => navigate("/contacts"));
        }}
      />
    </div>
  );
}
