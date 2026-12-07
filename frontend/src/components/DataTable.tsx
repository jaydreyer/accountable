/** Tables (T1, T2, T4, T7): search, sortable headings with arrows, row actions on hover and by keyboard. */
import { useState, type ReactNode } from "react";
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { Icon } from "./Icon";

export const tableSetup = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, basic: sortFn_basic },
});

export function columnsFor<T extends RowData>() {
  return createColumnHelper<typeof tableSetup, T>();
}

export interface RowActions {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}

export function DataTable<T extends RowData & { id: string }>({
  data,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns,
  searchLabel,
  emptyMessage,
  toolbar,
  onRowClick,
  rowActions,
  numericColumns = [],
}: {
  data: T[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: any[];
  searchLabel: string;
  emptyMessage: string;
  toolbar?: ReactNode;
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => RowActions;
  numericColumns?: string[];
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const table = useTable({
    features: tableSetup,
    columns,
    data,
    getRowId: (row: T) => row.id,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: "includesString",
    enableSortingRemoval: false,
    sortDescFirst: false,
  });
  const rows = table.getRowModel().rows;
  const searching = globalFilter.trim().length > 0;

  return (
    <section className="panel table-panel">
      <div className="table-toolbar">
        <label className="search">
          <Icon name="search" size={16} />
          <span className="sr-only">{searchLabel}</span>
          <input
            type="search"
            placeholder={searchLabel}
            value={globalFilter}
            onChange={(event) => setGlobalFilter(event.target.value)}
          />
        </label>
        <div className="grow" />
        {toolbar}
      </div>
      <table className="data-table">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const numeric = numericColumns.includes(header.column.id);
                return (
                  <th
                    key={header.id}
                    className={numeric ? "num-col" : undefined}
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                  >
                    {header.column.getCanSort() ? (
                      <button type="button" onClick={header.column.getToggleSortingHandler()}>
                        <table.FlexRender header={header} />
                        <span className="sort-arrow" aria-hidden="true">
                          {sorted === "asc" ? "↑" : sorted === "desc" ? "↓" : ""}
                        </span>
                      </button>
                    ) : (
                      <span className="sr-only">
                        <table.FlexRender header={header} />
                      </span>
                    )}
                  </th>
                );
              })}
              {rowActions && (
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((row) => {
            const actions = rowActions?.(row.original);
            return (
              <tr
                key={row.id}
                onClick={(event) => {
                  if ((event.target as HTMLElement).closest("a, button, input")) return;
                  onRowClick?.(row.original);
                }}
              >
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className={numericColumns.includes(cell.column.id) ? "num-col" : undefined}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
                {actions && (
                  <td className="actions-col">
                    <span className="row-actions">
                      <button type="button" className="btn btn-plain btn-small" aria-label={`Edit ${actions.label}`} onClick={actions.onEdit}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-plain btn-small" aria-label={`Delete ${actions.label}`} onClick={actions.onDelete}>
                        Delete
                      </button>
                    </span>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="table-empty" role="status">
          {searching ? `No results for “${globalFilter.trim()}”.` : emptyMessage}
        </p>
      )}
    </section>
  );
}
