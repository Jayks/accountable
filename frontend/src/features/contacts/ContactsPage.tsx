import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Link } from "react-router";

import { DataTable, FilterChip, type TableColumn } from "../../shared/DataTable";
import { DeleteDialog } from "../../shared/DeleteDialog";
import { PageTitle } from "../../shared/ui/PageTitle";
import { OrgLink } from "../organizations/OrgLink";
import { useContacts, type Contact, type Status } from "./api";
import { ContactForm } from "./ContactForm";
import { StatusBadge, STATUS_LABELS } from "./StatusBadge";
import { STATUSES } from "./schema";

const dash = <span className="muted">–</span>;

const columns: TableColumn<Contact>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (c) => c.name.toLowerCase(),
    cell: ({ row }) => <Link to={`/contacts/${row.original.id}`}>{row.original.name}</Link>,
  },
  {
    id: "organization",
    header: "Organization",
    accessorFn: (c) => c.organization_name?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => <OrgLink id={row.original.organization_id} name={row.original.organization_name} />,
  },
  {
    id: "job_title",
    header: "Job title",
    accessorFn: (c) => c.job_title?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => row.original.job_title ?? dash,
  },
  {
    id: "email",
    header: "Email",
    accessorFn: (c) => c.email?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => row.original.email ?? dash,
  },
  {
    id: "phone",
    header: "Phone",
    accessorFn: (c) => c.phone ?? undefined,
    sortUndefined: "last",
    cell: ({ row }) => (row.original.phone ? <span className="mono">{row.original.phone}</span> : dash),
  },
  {
    id: "status",
    header: "Status",
    accessorFn: (c) => STATUSES.indexOf(c.status),
    cell: ({ row }) => <StatusBadge status={row.original.status} />,
  },
];

export function ContactsPage() {
  const contacts = useContacts();
  const [params, setParams] = useSearchParams();
  const statusParam = params.get("status");
  // An unknown status in the URL (an old or hand-edited link) shows everyone, with All highlighted.
  const status: Status | "all" = STATUSES.find((s) => s === statusParam) ?? "all";
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);

  const searchText = useMemo(
    () => (c: Contact) =>
      [c.name, c.organization_name, c.job_title, c.email, c.phone, STATUS_LABELS[c.status]].filter(Boolean).join(" "),
    [],
  );
  const rowFilter = useMemo(() => (c: Contact) => status === "all" || c.status === status, [status]);
  const counts = (s: Status) => (contacts.data ?? []).filter((c) => c.status === s).length;

  const choose = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "all") next.delete("status");
        else next.set("status", value);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="page">
      <PageTitle>Contacts</PageTitle>
      <DataTable
        rows={contacts.data}
        isLoading={contacts.isLoading}
        isError={contacts.isError}
        onRetry={() => contacts.refetch()}
        columns={columns}
        noun="contact"
        getId={(c) => c.id}
        searchText={searchText}
        rowFilter={rowFilter}
        filterActive={status !== "all"}
        filters={
          <>
            <FilterChip
              label="All"
              count={contacts.data?.length}
              active={status === "all"}
              onClick={() => choose("all")}
            />
            {STATUSES.map((s) => (
              <FilterChip
                key={s}
                label={STATUS_LABELS[s]}
                count={counts(s)}
                active={status === s}
                onClick={() => choose(s)}
              />
            ))}
          </>
        }
        defaultSort={{ id: "name" }}
        openPath={(c) => `/contacts/${c.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        onNew={() => setEditing("new")}
        newLabel="New contact"
        emptyMessage="No contacts yet."
      />
      <ContactForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing === "new" ? null : editing}
      />
      <DeleteDialog kind="contact" resource="contacts" record={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
