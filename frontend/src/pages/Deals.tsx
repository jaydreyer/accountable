import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useDeals } from "../api/queries";
import { useStages } from "../api/stages";
import type { Deal } from "../api/types";
import { DataTable, columnsFor } from "../components/DataTable";
import { DeleteRecord } from "../components/DeleteRecord";
import { DealForm } from "../components/forms/DealForm";
import { Icon } from "../components/Icon";
import { LateTag } from "../components/LateTag";
import { HeaderBar } from "../components/layout/HeaderBar";
import { StageChip } from "../components/StageChip";
import { isLate } from "../lib/dates";
import { formatDate, formatMoney, formatPercent } from "../lib/format";
import { useToday } from "../lib/useToday";
import { useReopenToast } from "./DealPage";

const col = columnsFor<Deal>();

export function Deals() {
  const deals = useDeals();
  const stages = useStages();
  const today = useToday();
  const navigate = useNavigate();
  const reopenToast = useReopenToast();
  const [params, setParams] = useSearchParams();
  const stageFilter = params.get("stage") ?? "";
  const [form, setForm] = useState<{ open: boolean; deal: Deal | null }>({ open: false, deal: null });
  const [deleting, setDeleting] = useState<Deal | null>(null);

  const columns = useMemo(
    () => [
      col.accessor("name", {
        header: "Name",
        sortFn: "text",
        cell: (info) => (
          <Link className="row-link" to={`/deals/${info.row.original.id}`}>
            {info.getValue()}
          </Link>
        ),
      }),
      col.accessor("organization_name", {
        header: "Organization",
        sortFn: "text",
        cell: (info) => <Link to={`/organizations/${info.row.original.organization_id}`}>{info.getValue()}</Link>,
      }),
      col.accessor("main_contact_name", {
        header: "Main contact",
        sortFn: "text",
        cell: (info) => <Link to={`/contacts/${info.row.original.main_contact_id}`}>{info.getValue()}</Link>,
      }),
      col.accessor((row) => stages.label(row.stage), {
        id: "stage",
        header: "Stage",
        sortFn: (a: { original: Deal }, b: { original: Deal }) =>
          stages.stages.findIndex((s) => s.id === a.original.stage) - stages.stages.findIndex((s) => s.id === b.original.stage),
        cell: (info) => <StageChip stage={info.row.original.stage} />,
      }),
      col.accessor((row) => row.value.amount, {
        id: "value",
        header: "Value",
        sortFn: "basic",
        enableGlobalFilter: false,
        cell: (info) => <span className="num">{formatMoney(info.getValue())}</span>,
      }),
      col.accessor("probability", {
        header: "Probability",
        sortFn: "basic",
        enableGlobalFilter: false,
        cell: (info) => <span className="num">{formatPercent(info.getValue())}</span>,
      }),
      col.accessor("close_date", {
        header: "Close date",
        sortFn: "text",
        enableGlobalFilter: false,
        cell: (info) => (
          <span className="cell-date">
            <span className="num">{formatDate(info.getValue())}</span>
            {isLate(info.getValue(), stages.isOpen(info.row.original.stage), today) && <LateTag />}
          </span>
        ),
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stages, today],
  );

  const data = (deals.data ?? []).filter((d) => !stageFilter || d.stage === stageFilter);

  return (
    <>
      <HeaderBar title="Deals">
        <button type="button" className="btn btn-primary" onClick={() => setForm({ open: true, deal: null })}>
          <Icon name="plus" size={16} />
          Add deal
        </button>
      </HeaderBar>
      {deals.data && (
        <DataTable
          data={data}
          columns={columns}
          searchLabel="Search deals"
          emptyMessage={stageFilter ? `No deals at ${stages.label(stageFilter)}.` : "No deals yet. Add the first one."}
          numericColumns={["value", "probability"]}
          onRowClick={(d) => navigate(`/deals/${d.id}`)}
          rowActions={(d) => ({ label: d.name, onEdit: () => setForm({ open: true, deal: d }), onDelete: () => setDeleting(d) })}
          toolbar={
            <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <span className="label muted">Stage</span>
              <select
                value={stageFilter}
                onChange={(event) => setParams(event.target.value ? { stage: event.target.value } : {})}
                style={{ minHeight: 34 }}
              >
                <option value="">All stages</option>
                {stages.stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          }
        />
      )}
      <DealForm open={form.open} deal={form.deal} onClose={() => setForm({ open: false, deal: null })} onSaved={reopenToast} />
      <DeleteRecord type="deal" id={deleting?.id ?? null} open={deleting !== null} onClose={() => setDeleting(null)} />
    </>
  );
}
