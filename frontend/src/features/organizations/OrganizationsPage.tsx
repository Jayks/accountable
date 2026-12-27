import { useMemo, useState } from "react";
import { Link } from "react-router";

import { ALIGN_RIGHT, DataTable, type TableColumn } from "../../shared/DataTable";
import { DeleteDialog } from "../../shared/DeleteDialog";
import { money } from "../../shared/format";
import { PageTitle } from "../../shared/ui/PageTitle";
import { useOrganizations, type Organization } from "./api";
import { OrganizationForm } from "./OrganizationForm";

const dash = <span className="muted">–</span>;

const columns: TableColumn<Organization>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (o) => o.name.toLowerCase(),
    cell: ({ row }) => <Link to={`/organizations/${row.original.id}`}>{row.original.name}</Link>,
  },
  {
    id: "industry",
    header: "Industry",
    accessorFn: (o) => o.industry?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => row.original.industry ?? dash,
  },
  {
    id: "website",
    header: "Website",
    accessorFn: (o) => o.website?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) =>
      row.original.website ? <span className="muted">{row.original.website.replace(/^https?:\/\//, "")}</span> : dash,
  },
  {
    id: "contacts",
    header: "Contacts",
    accessorFn: (o) => o.contact_count,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{row.original.contact_count}</span>,
  },
  {
    id: "open_deals",
    header: "Open deals",
    accessorFn: (o) => o.open_deal_count,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{row.original.open_deal_count}</span>,
  },
  {
    id: "open_value",
    header: "Open value",
    accessorFn: (o) => o.open_value,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{money(row.original.open_value)}</span>,
  },
];

export function OrganizationsPage() {
  const organizations = useOrganizations();
  const [editing, setEditing] = useState<Organization | "new" | null>(null);
  const [deleting, setDeleting] = useState<Organization | null>(null);
  const searchText = useMemo(() => (o: Organization) => [o.name, o.industry, o.website].filter(Boolean).join(" "), []);

  return (
    <div className="page">
      <PageTitle>Organizations</PageTitle>
      <DataTable
        rows={organizations.data}
        isLoading={organizations.isLoading}
        isError={organizations.isError}
        onRetry={() => organizations.refetch()}
        columns={columns}
        noun="organization"
        getId={(o) => o.id}
        searchText={searchText}
        defaultSort={{ id: "name" }}
        openPath={(o) => `/organizations/${o.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        onNew={() => setEditing("new")}
        newLabel="New organization"
        emptyMessage="No organizations yet."
      />
      <OrganizationForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        organization={editing === "new" ? null : editing}
      />
      <DeleteDialog kind="organization" resource="organizations" record={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
