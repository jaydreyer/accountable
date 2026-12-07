import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useContacts } from "../api/queries";
import type { Contact, ContactStatus } from "../api/types";
import { DataTable, columnsFor } from "../components/DataTable";
import { DeleteRecord } from "../components/DeleteRecord";
import { CONTACT_STATUSES, ContactForm } from "../components/forms/ContactForm";
import { Icon } from "../components/Icon";
import { HeaderBar } from "../components/layout/HeaderBar";

const col = columnsFor<Contact>();

const STATUS_STYLE: Record<ContactStatus, { bg: string; fg: string }> = {
  lead: { bg: "var(--bg)", fg: "var(--ink)" },
  qualified: { bg: "rgba(255, 193, 69, 0.28)", fg: "var(--mari-ink)" },
  customer: { bg: "rgba(6, 214, 160, 0.2)", fg: "var(--sea-ink)" },
};

export function StatusChip({ status }: { status: ContactStatus }) {
  const label = CONTACT_STATUSES.find((s) => s.id === status)?.label ?? status;
  return (
    <span className="chip" style={{ background: STATUS_STYLE[status].bg, color: STATUS_STYLE[status].fg }}>
      {label}
    </span>
  );
}

/** T8: All, Lead, Qualified or Customer. */
export function filterByStatus(contacts: Contact[], status: ContactStatus | "all"): Contact[] {
  return status === "all" ? contacts : contacts.filter((c) => c.status === status);
}

export function Contacts() {
  const contacts = useContacts();
  const navigate = useNavigate();
  const [status, setStatus] = useState<ContactStatus | "all">("all");
  const [form, setForm] = useState<{ open: boolean; contact: Contact | null }>({ open: false, contact: null });
  const [deleting, setDeleting] = useState<Contact | null>(null);

  const columns = useMemo(
    () => [
      col.accessor("full_name", {
        header: "Name",
        sortFn: "text",
        cell: (info) => (
          <Link className="row-link" to={`/contacts/${info.row.original.id}`}>
            {info.getValue()}
          </Link>
        ),
      }),
      col.accessor("organization_name", {
        header: "Organization",
        sortFn: "text",
        cell: (info) => <Link to={`/organizations/${info.row.original.organization_id}`}>{info.getValue()}</Link>,
      }),
      col.accessor("job_title", { header: "Job title", sortFn: "text", cell: (info) => info.getValue() ?? "" }),
      col.accessor("email", { header: "Email", sortFn: "text", cell: (info) => info.getValue() ?? "" }),
      col.accessor("phone", { header: "Phone", sortFn: "text", cell: (info) => <span className="num">{info.getValue() ?? ""}</span> }),
      col.accessor("status", { header: "Status", sortFn: "text", cell: (info) => <StatusChip status={info.getValue()} /> }),
    ],
    [],
  );

  const data = filterByStatus(contacts.data ?? [], status);

  return (
    <>
      <HeaderBar title="Contacts">
        <button type="button" className="btn btn-primary" onClick={() => setForm({ open: true, contact: null })}>
          <Icon name="plus" size={16} />
          Add contact
        </button>
      </HeaderBar>
      {contacts.data && (
        <DataTable
          data={data}
          columns={columns}
          searchLabel="Search contacts"
          emptyMessage={status === "all" ? "No contacts yet. Add the first one." : "No contacts with this status."}
          onRowClick={(c) => navigate(`/contacts/${c.id}`)}
          rowActions={(c) => ({
            label: c.full_name,
            onEdit: () => setForm({ open: true, contact: c }),
            onDelete: () => setDeleting(c),
          })}
          toolbar={
            <div className="segmented" role="group" aria-label="Filter by status">
              {[{ id: "all", label: "All" }, ...CONTACT_STATUSES].map((s) => (
                <button key={s.id} type="button" aria-pressed={status === s.id} onClick={() => setStatus(s.id as ContactStatus | "all")}>
                  {s.label}
                </button>
              ))}
            </div>
          }
        />
      )}
      <ContactForm open={form.open} contact={form.contact} onClose={() => setForm({ open: false, contact: null })} />
      <DeleteRecord type="contact" id={deleting?.id ?? null} open={deleting !== null} onClose={() => setDeleting(null)} />
    </>
  );
}
