import {
  createSortedRowModel,
  flexRender,
  metaHelper,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, type MouseEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";

import styles from "./DataTable.module.css";
import { Button, IconButton } from "./ui/Button";
import { EmptyState, ErrorPanel } from "./ui/EmptyState";
import { SkeletonRows } from "./ui/Skeleton";

// The table only sorts. These are the sort functions the "auto" choice picks from by a column's values.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, datetime: sortFn_datetime, basic: sortFn_basic },
  columnMeta: metaHelper<{ align?: "right" }>(),
});

/** A column of a DataTable. */
export type TableColumn<T extends RowData> = ColumnDef<typeof features, T>;

/** Column `meta` for money and dates, which line up on the right. */
export const ALIGN_RIGHT = { align: "right" } as const;

type Props<T extends RowData> = {
  rows: T[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  columns: TableColumn<T>[];
  /** Singular, for the count and messages: "contact". */
  noun: string;
  getId: (row: T) => number;
  /** All the text the search looks through. */
  searchText: (row: T) => string;
  /** A filter that comes from outside the table (status, stage). */
  rowFilter?: (row: T) => boolean;
  filterActive?: boolean;
  filters?: ReactNode;
  defaultSort: { id: string; desc?: boolean };
  openPath: (row: T) => string;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  onNew: () => void;
  newLabel: string;
  emptyMessage: string;
};

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** The sort in the URL, or the default when it's missing or names no column (an old or hand-edited link). */
export function parseSort(
  value: string | null,
  fallback: { id: string; desc?: boolean },
  columnIds: string[],
): SortingState {
  const parsed = value?.startsWith("-")
    ? { id: value.slice(1), desc: true }
    : value
      ? { id: value, desc: false }
      : null;
  return parsed && columnIds.includes(parsed.id) ? [parsed] : [{ id: fallback.id, desc: !!fallback.desc }];
}

const columnId = <T extends RowData>(column: TableColumn<T>) =>
  column.id ?? ("accessorKey" in column ? String(column.accessorKey) : "");

export function DataTable<T extends RowData>(props: Props<T>) {
  const {
    rows,
    columns,
    noun,
    getId,
    searchText,
    rowFilter,
    filterActive,
    filters,
    defaultSort,
    openPath,
    onEdit,
    onDelete,
    onNew,
    newLabel,
  } = props;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const q = params.get("q") ?? "";
  const sortParam = params.get("sort");
  // Stable between renders: a new array each time makes the table recompute and re-render forever.
  const columnIds = columns.map(columnId).join(" ");
  // Keyed on the default's fields, not the object: call sites pass a new object literal each render.
  const { id: defaultSortId, desc: defaultSortDesc } = defaultSort;
  const sorting = useMemo(
    () => parseSort(sortParam, { id: defaultSortId, desc: defaultSortDesc }, columnIds.split(" ")),
    [sortParam, defaultSortId, defaultSortDesc, columnIds],
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(
      (row) => (!rowFilter || rowFilter(row)) && (!needle || searchText(row).toLowerCase().includes(needle)),
    );
  }, [rows, q, rowFilter, searchText]);

  const setParam = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const table = useTable({
    features,
    data: visible,
    columns,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (next[0]) setParam("sort", `${next[0].desc ? "-" : ""}${next[0].id}`);
    },
    enableSortingRemoval: false,
    sortDescFirst: false,
    enableMultiSort: false,
    getRowId: (row) => String(getId(row)),
  });

  const total = rows?.length ?? 0;
  const narrowed = q.trim() !== "" || !!filterActive;
  const count = narrowed ? `${visible.length} of ${plural(total, noun)}` : plural(total, noun);

  const openRow = (row: T) => (event: MouseEvent) => {
    if ((event.target as HTMLElement).closest("a, button, input, select")) return;
    navigate(openPath(row));
  };

  let body: ReactNode;
  if (props.isError) body = <ErrorPanel onRetry={props.onRetry} />;
  else if (props.isLoading || !rows) body = <SkeletonRows rows={8} height={24} />;
  else if (total === 0)
    body = (
      <EmptyState
        message={props.emptyMessage}
        action={
          <Button variant="primary" icon={<Plus size={16} />} onClick={onNew}>
            {newLabel}
          </Button>
        }
      />
    );
  else if (visible.length === 0)
    body = <EmptyState message={q.trim() ? `No ${noun}s match “${q.trim()}”.` : `No ${noun}s match these filters.`} />;
  else
    body = (
      <table className={styles.table}>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const right = header.column.columnDef.meta?.align === "right";
                return (
                  <th
                    key={header.id}
                    className={right ? styles.right : undefined}
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
                  >
                    <button type="button" onClick={header.column.getToggleSortingHandler()}>
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {sorted === "asc" && <ArrowUp size={14} aria-hidden="true" />}
                      {sorted === "desc" && <ArrowDown size={14} aria-hidden="true" />}
                    </button>
                  </th>
                );
              })}
              <th className={styles.actionsCell}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} onClick={openRow(row.original)}>
              {row.getAllCells().map((cell) => (
                <td
                  key={cell.id}
                  className={`${styles.cell} ${cell.column.columnDef.meta?.align === "right" ? styles.right : ""}`}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
              <td className={styles.actionsCell}>
                <span className={styles.actions}>
                  <IconButton label={`Edit ${noun}`} onClick={() => onEdit(row.original)}>
                    <Pencil size={16} />
                  </IconButton>
                  <IconButton label={`Delete ${noun}`} onClick={() => onDelete(row.original)}>
                    <Trash2 size={16} />
                  </IconButton>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );

  return (
    <section className={styles.panel}>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={16} aria-hidden="true" />
          <input
            className="input"
            type="search"
            aria-label={`Search ${noun}s`}
            placeholder={`Search ${noun}s`}
            value={q}
            onChange={(e) => setParam("q", e.target.value)}
          />
        </div>
        {filters && <div className={styles.filters}>{filters}</div>}
        <span className={styles.count} aria-live="polite">
          {rows ? count : ""}
        </span>
        <Button variant="primary" icon={<Plus size={16} />} onClick={onNew}>
          {newLabel}
        </Button>
      </div>
      {body}
    </section>
  );
}

/** A filter chip with an optional count. */
export function FilterChip({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.chip} aria-pressed={active} onClick={onClick}>
      {label}
      {count !== undefined && <span className={styles.chipCount}>{count}</span>}
    </button>
  );
}

export const tableStyles = styles;
