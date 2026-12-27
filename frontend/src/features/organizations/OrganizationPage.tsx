import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate, useParams } from "react-router";

import { DeleteDialog } from "../../shared/DeleteDialog";
import { money } from "../../shared/format";
import { Badge } from "../../shared/ui/Badge";
import { Button } from "../../shared/ui/Button";
import { EmptyState, ErrorPanel } from "../../shared/ui/EmptyState";
import { Skeleton } from "../../shared/ui/Skeleton";
import {
  DetailPanel,
  DetailRow,
  Fact,
  RecordColumns,
  RecordHeader,
  recordStyles as styles,
} from "../../shared/ui/Record";
import { ApiError, recordId } from "../../shared/api";
import { Panel } from "../../shared/ui/PageTitle";
import { Timeline } from "../activities/Timeline";
import { ContactForm } from "../contacts/ContactForm";
import { StatusBadge } from "../contacts/StatusBadge";
import { DealForm } from "../deals/DealForm";
import { LateBadge } from "../deals/LateBadge";
import { StageBadge } from "../deals/StageBadge";
import { useOrganization, type OrganizationDetail } from "./api";
import { OrganizationForm } from "./OrganizationForm";

export function OrganizationPage() {
  const param = recordId(useParams().id);
  const id = param ?? 0;
  const navigate = useNavigate();
  const [gone, setGone] = useState(false);
  const org = useOrganization(id, !gone && param !== null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newContact, setNewContact] = useState(false);
  const [newDeal, setNewDeal] = useState(false);

  if (param === null || org.isError) {
    const missing = param === null || (org.error instanceof ApiError && org.error.status === 404);
    return (
      <div className="page">
        <Panel>
          <ErrorPanel
            message={missing ? "That organization doesn't exist." : "This page couldn't load."}
            onRetry={missing ? undefined : () => org.refetch()}
          />
        </Panel>
      </div>
    );
  }
  if (!org.data) {
    return (
      <div className="page">
        <Skeleton height={120} style={{ borderRadius: 16 }} />
      </div>
    );
  }
  const o = org.data;

  return (
    <div className="page">
      <RecordHeader
        title={o.name}
        badges={o.industry ? <Badge tone="cerulean">{o.industry}</Badge> : undefined}
        actions={
          <>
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
            <Fact label="Open pipeline">
              <span className="mono">{money(o.open_value)}</span>
            </Fact>
            <Fact label="Expected revenue">
              <span className="mono">{money(o.open_expected)}</span>
            </Fact>
            <Fact label="Open deals">
              <span className="mono">{o.open_deal_count}</span>
            </Fact>
            <Fact label="Contacts">
              <span className="mono">{o.contact_count}</span>
            </Fact>
          </>
        }
      />
      <RecordColumns
        left={
          <>
            <OrganizationDetails organization={o} />
            <OrganizationContacts contacts={o.contacts} onNew={() => setNewContact(true)} />
            <OrganizationDeals deals={o.deals} onNew={() => setNewDeal(true)} />
          </>
        }
        right={
          <DetailPanel title="Timeline">
            <Timeline resource="organizations" id={id} />
          </DetailPanel>
        }
      />
      <OrganizationForm open={editing} onOpenChange={setEditing} organization={o} />
      <ContactForm open={newContact} onOpenChange={setNewContact} organizationId={o.id} />
      <DealForm open={newDeal} onOpenChange={setNewDeal} defaults={{ organization_id: o.id }} />
      <DeleteDialog
        kind="organization"
        resource="organizations"
        record={deleting ? o : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => {
          setGone(true);
          flushSync(() => navigate("/organizations"));
        }}
      />
    </div>
  );
}

function OrganizationDetails({ organization: o }: { organization: OrganizationDetail }) {
  return (
    <DetailPanel title="Details">
      <DetailRow label="Website">
        {o.website ? (
          <a href={o.website} target="_blank" rel="noreferrer">
            {o.website.replace(/^https?:\/\//, "")}
          </a>
        ) : (
          <span className="muted">No website</span>
        )}
      </DetailRow>
      <DetailRow label="Industry">{o.industry ?? <span className="muted">Not set</span>}</DetailRow>
      <DetailRow label="Notes">{o.notes ?? <span className="muted">No notes</span>}</DetailRow>
    </DetailPanel>
  );
}

function OrganizationContacts({ contacts, onNew }: { contacts: OrganizationDetail["contacts"]; onNew: () => void }) {
  return (
    <DetailPanel
      title={`Contacts (${contacts.length})`}
      action={
        <Button size="sm" icon={<Plus size={14} />} onClick={onNew}>
          New contact
        </Button>
      }
    >
      {contacts.length === 0 ? (
        <EmptyState message="No contacts yet." />
      ) : (
        <ul className={styles.list}>
          {contacts.map((c) => (
            <li key={c.id}>
              <span className={styles.itemMain}>
                <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                <span className={styles.itemSub}>{c.job_title ?? c.email ?? ""}</span>
              </span>
              <StatusBadge status={c.status} />
            </li>
          ))}
        </ul>
      )}
    </DetailPanel>
  );
}

function OrganizationDeals({ deals, onNew }: { deals: OrganizationDetail["deals"]; onNew: () => void }) {
  return (
    <DetailPanel
      title={`Deals (${deals.length})`}
      action={
        <Button size="sm" icon={<Plus size={14} />} onClick={onNew}>
          New deal
        </Button>
      }
    >
      {deals.length === 0 ? (
        <EmptyState message="No deals yet." />
      ) : (
        <ul className={styles.list}>
          {deals.map((d) => (
            <li key={d.id}>
              <span className={styles.itemMain}>
                <Link to={`/deals/${d.id}`}>{d.name}</Link>
                <span className={styles.itemSub}>{d.contact_name ?? "No main contact"}</span>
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
  );
}
