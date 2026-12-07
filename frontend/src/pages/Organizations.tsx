import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useOrganizations } from "../api/queries";
import type { Organization } from "../api/types";
import { DataTable, columnsFor } from "../components/DataTable";
import { DeleteRecord } from "../components/DeleteRecord";
import { OrganizationForm } from "../components/forms/OrganizationForm";
import { Icon } from "../components/Icon";
import { HeaderBar } from "../components/layout/HeaderBar";
import { formatMoney } from "../lib/format";

const col = columnsFor<Organization>();

export function displayWebsite(url: string | null): string {
  return (url ?? "").replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function Organizations() {
  const organizations = useOrganizations();
  const navigate = useNavigate();
  const [form, setForm] = useState<{ open: boolean; org: Organization | null }>({ open: false, org: null });
  const [deleting, setDeleting] = useState<Organization | null>(null);

  const columns = useMemo(
    () => [
      col.accessor("name", {
        header: "Name",
        sortFn: "text",
        cell: (info) => (
          <Link className="row-link" to={`/organizations/${info.row.original.id}`}>
            {info.getValue()}
          </Link>
        ),
      }),
      col.accessor("industry", { header: "Industry", sortFn: "text", cell: (info) => info.getValue() ?? "" }),
      col.accessor("website", { header: "Website", sortFn: "text", cell: (info) => displayWebsite(info.getValue()) }),
      col.accessor("contact_count", { header: "Contacts", sortFn: "basic", enableGlobalFilter: false, cell: (info) => <span className="num">{info.getValue()}</span> }),
      col.accessor("open_deal_count", { header: "Open deals", sortFn: "basic", enableGlobalFilter: false, cell: (info) => <span className="num">{info.getValue()}</span> }),
      col.accessor((row) => row.open_value.amount, {
        id: "open_value",
        header: "Open value",
        sortFn: "basic",
        enableGlobalFilter: false,
        cell: (info) => <span className="num">{formatMoney(info.getValue())}</span>,
      }),
    ],
    [],
  );

  return (
    <>
      <HeaderBar title="Organizations">
        <button type="button" className="btn btn-primary" onClick={() => setForm({ open: true, org: null })}>
          <Icon name="plus" size={16} />
          Add organization
        </button>
      </HeaderBar>
      {organizations.data && (
        <DataTable
          data={organizations.data}
          columns={columns}
          searchLabel="Search organizations"
          emptyMessage="No organizations yet. Add the first one."
          numericColumns={["contact_count", "open_deal_count", "open_value"]}
          onRowClick={(org) => navigate(`/organizations/${org.id}`)}
          rowActions={(org) => ({
            label: org.name,
            onEdit: () => setForm({ open: true, org }),
            onDelete: () => setDeleting(org),
          })}
        />
      )}
      <OrganizationForm open={form.open} organization={form.org} onClose={() => setForm({ open: false, org: null })} />
      <DeleteRecord type="organization" id={deleting?.id ?? null} open={deleting !== null} onClose={() => setDeleting(null)} />
    </>
  );
}
