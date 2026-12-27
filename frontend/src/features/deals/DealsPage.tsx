import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { ALIGN_RIGHT, DataTable, FilterChip, type TableColumn } from "../../shared/DataTable";
import { DeleteDialog } from "../../shared/DeleteDialog";
import { formatDate, money } from "../../shared/format";
import { PageTitle } from "../../shared/ui/PageTitle";
import { ContactLink } from "../contacts/ContactLink";
import { OrgLink } from "../organizations/OrgLink";
import { useDeals, type Deal } from "./api";
import { DealForm } from "./DealForm";
import { LateBadge } from "./LateBadge";
import { StageBadge } from "./StageBadge";
import { STAGES, isOpenStage } from "./stages";

const columns: TableColumn<Deal>[] = [
  {
    id: "name",
    header: "Name",
    accessorFn: (d) => d.name.toLowerCase(),
    cell: ({ row }) => <Link to={`/deals/${row.original.id}`}>{row.original.name}</Link>,
  },
  {
    id: "organization",
    header: "Organization",
    accessorFn: (d) => d.organization_name?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => <OrgLink id={row.original.organization_id} name={row.original.organization_name} />,
  },
  {
    id: "contact",
    header: "Main contact",
    accessorFn: (d) => d.contact_name?.toLowerCase(),
    sortUndefined: "last",
    cell: ({ row }) => <ContactLink id={row.original.contact_id} name={row.original.contact_name} />,
  },
  {
    id: "stage",
    header: "Stage",
    accessorFn: (d) => STAGES.findIndex((s) => s.key === d.stage),
    cell: ({ row }) => <StageBadge stage={row.original.stage} />,
  },
  {
    id: "value",
    header: "Value",
    accessorFn: (d) => d.value,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{money(row.original.value)}</span>,
  },
  {
    id: "probability",
    header: "Probability",
    accessorFn: (d) => d.probability,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{row.original.probability}%</span>,
  },
  {
    id: "expected",
    header: "Expected revenue",
    accessorFn: (d) => d.expected_revenue,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => <span className="mono">{money(row.original.expected_revenue)}</span>,
  },
  {
    id: "close_date",
    header: "Close date",
    accessorFn: (d) => d.close_date,
    meta: ALIGN_RIGHT,
    cell: ({ row }) => (
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
        {row.original.late && <LateBadge />}
        <span className="mono">{formatDate(row.original.close_date)}</span>
      </span>
    ),
  },
];

export function DealsPage() {
  const deals = useDeals();
  const [params, setParams] = useSearchParams();
  const stageParam = params.get("stage");
  // An unknown stage in the URL (an old or hand-edited link) falls back to the default, All open.
  const stage = stageParam === "all" || STAGES.some((s) => s.key === stageParam) ? (stageParam as string) : "open";
  const [editing, setEditing] = useState<Deal | "new" | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);

  const searchText = useMemo(
    () => (d: Deal) =>
      [d.name, d.organization_name, d.contact_name, STAGES.find((s) => s.key === d.stage)?.label]
        .filter(Boolean)
        .join(" "),
    [],
  );
  const rowFilter = useMemo(
    () => (d: Deal) => stage === "all" || (stage === "open" ? isOpenStage(d.stage) : d.stage === stage),
    [stage],
  );

  const choose = (value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "open") next.delete("stage");
        else next.set("stage", value);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="page">
      <PageTitle>Deals</PageTitle>
      <DataTable
        rows={deals.data}
        isLoading={deals.isLoading}
        isError={deals.isError}
        onRetry={() => deals.refetch()}
        columns={columns}
        noun="deal"
        getId={(d) => d.id}
        searchText={searchText}
        rowFilter={rowFilter}
        filterActive={stage !== "all"}
        filters={
          <>
            <FilterChip label="All open" active={stage === "open"} onClick={() => choose("open")} />
            <FilterChip label="All" active={stage === "all"} onClick={() => choose("all")} />
            {STAGES.map((s) => (
              <FilterChip key={s.key} label={s.label} active={stage === s.key} onClick={() => choose(s.key)} />
            ))}
          </>
        }
        defaultSort={{ id: "close_date" }}
        openPath={(d) => `/deals/${d.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        onNew={() => setEditing("new")}
        newLabel="New deal"
        emptyMessage="No deals yet."
      />
      <DealForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        deal={editing === "new" ? null : editing}
      />
      <DeleteDialog kind="deal" resource="deals" record={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
