import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useContacts, useDealsWhere, useOrganization } from "../api/queries";
import { useStages } from "../api/stages";
import { DeleteRecord } from "../components/DeleteRecord";
import { ContactForm } from "../components/forms/ContactForm";
import { DealForm } from "../components/forms/DealForm";
import { OrganizationForm } from "../components/forms/OrganizationForm";
import { Icon } from "../components/Icon";
import { LateTag } from "../components/LateTag";
import { StageChip } from "../components/StageChip";
import { isLate } from "../lib/dates";
import { formatDate, formatMoney } from "../lib/format";
import { useToday } from "../lib/useToday";
import { plural } from "../lib/words";
import { StatusChip } from "./Contacts";
import { NotFound } from "./NotFound";
import { displayWebsite } from "./Organizations";

/** R1: details, its contacts, and its deals with their stages; add either from here. */
export function OrganizationPage() {
  const { organizationId } = useParams();
  const organization = useOrganization(organizationId);
  const contacts = useContacts(organizationId);
  const deals = useDealsWhere(`organization_id=${organizationId}`);
  const stages = useStages();
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const [addingDeal, setAddingDeal] = useState(false);

  if (organization.isError) return <NotFound what="organization" />;
  const org = organization.data;
  if (!org) return null;

  return (
    <>
      <section className="panel record-head">
        <div className="top">
          <div>
            <Link to="/organizations" className="kind">
              Organizations
            </Link>
            <h1>{org.name}</h1>
          </div>
          <div className="head-actions" style={{ gap: 8 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Icon name="edit" size={15} />
              Edit
            </button>
            <button type="button" className="btn btn-plain" onClick={() => setDeleting(true)}>
              <Icon name="trash" size={15} />
              Delete
            </button>
          </div>
        </div>
        <div className="facts">
          {org.industry && <span className="fact">{org.industry}</span>}
          {org.website && (
            <a className="fact" href={org.website} target="_blank" rel="noreferrer">
              {displayWebsite(org.website)}
            </a>
          )}
          <span className="fact">
            <b className="num">{org.contact_count}</b> {org.contact_count === 1 ? "contact" : "contacts"}
          </span>
          <span className="fact">
            <b className="num">{org.open_deal_count}</b> open {org.open_deal_count === 1 ? "deal" : "deals"}
          </span>
          <span className="fact">
            Open value <b className="num">{formatMoney(org.open_value)}</b>
          </span>
        </div>
        {org.notes && <p style={{ margin: 0 }}>{org.notes}</p>}
      </section>

      <div className="row row-1-1" style={{ alignItems: "start" }}>
        <section className="panel" aria-labelledby="org-contacts">
          <div className="panel-head">
            <div>
              <h2 id="org-contacts">Contacts</h2>
              <p className="sub">{plural(contacts.data?.length ?? 0, "person", "people")} at {org.name}</p>
            </div>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setAddingContact(true)}>
              <Icon name="plus" size={14} />
              Add contact
            </button>
          </div>
          {contacts.data && contacts.data.length === 0 && <p className="empty-line">No contacts yet.</p>}
          <ul className="list">
            {(contacts.data ?? []).map((c) => (
              <li key={c.id}>
                <span className="main-line">
                  <Link to={`/contacts/${c.id}`}>{c.full_name}</Link>
                  <small>{c.job_title}</small>
                </span>
                <StatusChip status={c.status} />
              </li>
            ))}
          </ul>
        </section>
        <section className="panel" aria-labelledby="org-deals">
          <div className="panel-head">
            <div>
              <h2 id="org-deals">Deals</h2>
              <p className="sub">Every deal with {org.name}, by stage</p>
            </div>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setAddingDeal(true)}>
              <Icon name="plus" size={14} />
              Add deal
            </button>
          </div>
          {deals.data && deals.data.length === 0 && <p className="empty-line">No deals yet.</p>}
          <ul className="list">
            {(deals.data ?? []).map((d) => (
              <li key={d.id}>
                <span className="main-line">
                  <Link to={`/deals/${d.id}`}>{d.name}</Link>
                  <small className="num">
                    {formatMoney(d.value)} · {formatDate(d.close_date)}{" "}
                    {isLate(d.close_date, stages.isOpen(d.stage), today) && <LateTag />}
                  </small>
                </span>
                <StageChip stage={d.stage} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <OrganizationForm open={editing} organization={org} onClose={() => setEditing(false)} />
      <ContactForm open={addingContact} organizationId={org.id} onClose={() => setAddingContact(false)} />
      <DealForm open={addingDeal} defaults={{ organization_id: org.id }} onClose={() => setAddingDeal(false)} />
      <DeleteRecord
        type="organization"
        id={org.id}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate("/organizations")}
      />
    </>
  );
}
