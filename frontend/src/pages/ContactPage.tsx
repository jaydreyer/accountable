import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useActivities, useContact, useDealsWhere } from "../api/queries";
import { useStages } from "../api/stages";
import type { Activity } from "../api/types";
import { DeleteRecord } from "../components/DeleteRecord";
import { ActivityForm } from "../components/forms/ActivityForm";
import { ContactForm } from "../components/forms/ContactForm";
import { Icon } from "../components/Icon";
import { LateTag } from "../components/LateTag";
import { StageChip } from "../components/StageChip";
import { Timeline } from "../components/Timeline";
import { isLate } from "../lib/dates";
import { formatDate, formatMoney } from "../lib/format";
import { useToday } from "../lib/useToday";
import { StatusChip } from "./Contacts";
import { NotFound } from "./NotFound";

/** R2: details, organization link, deals and timeline, with "Log activity". */
export function ContactPage() {
  const { contactId } = useParams();
  const contact = useContact(contactId);
  const deals = useDealsWhere(`main_contact_id=${contactId}`);
  const activities = useActivities(`contact_id=${contactId}`);
  const stages = useStages();
  const today = useToday();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activityForm, setActivityForm] = useState<{ open: boolean; activity: Activity | null }>({ open: false, activity: null });

  if (contact.isError) return <NotFound what="contact" />;
  const c = contact.data;
  if (!c) return null;

  return (
    <>
      <section className="panel record-head">
        <div className="top">
          <div>
            <Link to="/contacts" className="kind">
              Contacts
            </Link>
            <h1>{c.full_name}</h1>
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
          <StatusChip status={c.status} />
          {c.job_title && <span className="fact">{c.job_title}</span>}
          <Link className="fact" to={`/organizations/${c.organization_id}`}>
            <Icon name="orgs" size={14} />
            {c.organization_name}
          </Link>
          {c.email && (
            <a className="fact" href={`mailto:${c.email}`}>
              {c.email}
            </a>
          )}
          {c.phone && <span className="fact num">{c.phone}</span>}
        </div>
      </section>

      <div className="row row-2-3">
        <section className="panel" aria-labelledby="contact-deals">
          <div className="panel-head">
            <div>
              <h2 id="contact-deals">Deals</h2>
              <p className="sub">Where {c.first_name} is the main contact</p>
            </div>
          </div>
          {deals.data && deals.data.length === 0 && <p className="empty-line">Not the main contact of any deal.</p>}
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
        <section aria-labelledby="contact-timeline" className="stack-gap" style={{ gap: 12 }}>
          <div className="panel-head" style={{ margin: 0, alignItems: "center" }}>
            <h2 id="contact-timeline" style={{ fontSize: 17 }}>
              Timeline
            </h2>
            <button type="button" className="btn btn-primary" onClick={() => setActivityForm({ open: true, activity: null })}>
              <Icon name="plus" size={16} />
              Log activity
            </button>
          </div>
          {activities.data && (
            <Timeline
              activities={activities.data}
              context="contact"
              today={today}
              onEdit={(activity) => setActivityForm({ open: true, activity })}
            />
          )}
        </section>
      </div>

      <ContactForm open={editing} contact={c} onClose={() => setEditing(false)} />
      <ActivityForm
        open={activityForm.open}
        activity={activityForm.activity}
        target={{ contact_id: c.id }}
        onClose={() => setActivityForm({ open: false, activity: null })}
      />
      <DeleteRecord type="contact" id={c.id} open={deleting} onClose={() => setDeleting(false)} onDeleted={() => navigate("/contacts")} />
    </>
  );
}
