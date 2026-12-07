import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useActivities, useDeal, useSave } from "../api/queries";
import { stageColor, useStages } from "../api/stages";
import type { Activity, Deal, StageId } from "../api/types";
import { DeleteRecord } from "../components/DeleteRecord";
import { ActivityForm } from "../components/forms/ActivityForm";
import { DealForm } from "../components/forms/DealForm";
import { Icon } from "../components/Icon";
import { LateTag } from "../components/LateTag";
import { StageChip } from "../components/StageChip";
import { Timeline } from "../components/Timeline";
import { useToast } from "../components/Toast";
import { errorMessage } from "../lib/api";
import { isLate } from "../lib/dates";
import { formatDate, formatMoney, formatPercent } from "../lib/format";
import { expectedCents } from "../lib/pipeline";
import { useToday } from "../lib/useToday";
import { NotFound } from "./NotFound";

/** S4: a toast when a won or lost deal is reopened and gets a new close date. */
export function useReopenToast() {
  const stages = useStages();
  const { show } = useToast();
  return useCallback(
    (saved: Deal, previous: Deal | null) => {
      if (previous && !stages.isOpen(previous.stage) && stages.isOpen(saved.stage)) {
        show(`Reopened ${saved.name}. Its close date is now ${formatDate(saved.close_date)}.`);
      }
    },
    [stages, show],
  );
}

/** R3: details, stage changes with the same rules as the board, expected revenue, timeline. */
export function DealPage() {
  const { dealId } = useParams();
  const deal = useDeal(dealId);
  const activities = useActivities(`deal_id=${dealId}`);
  const stages = useStages();
  const today = useToday();
  const navigate = useNavigate();
  const save = useSave<Deal>("deals");
  const reopenToast = useReopenToast();
  const { show } = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activityForm, setActivityForm] = useState<{ open: boolean; activity: Activity | null }>({ open: false, activity: null });

  if (deal.isError) return <NotFound what="deal" />;
  const d = deal.data;
  if (!d) return null;
  const late = isLate(d.close_date, stages.isOpen(d.stage), today);

  const changeStage = async (stage: StageId) => {
    if (stage === d.stage || save.isPending) return;
    try {
      const saved = await save.mutateAsync({ id: d.id, body: { stage } });
      show(`Moved ${saved.name} to ${stages.label(stage)}`);
      reopenToast(saved, d);
    } catch (error) {
      show(errorMessage(error), "error");
    }
  };

  return (
    <>
      <section className="panel record-head">
        <div className="top">
          <div>
            <Link to="/deals" className="kind">
              Deals
            </Link>
            <h1>{d.name}</h1>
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
          <StageChip stage={d.stage} />
          <span className="fact">
            <b className="num">{formatMoney(d.value)}</b>
          </span>
          <Link className="fact" to={`/organizations/${d.organization_id}`}>
            <Icon name="orgs" size={14} />
            {d.organization_name}
          </Link>
          <Link className="fact" to={`/contacts/${d.main_contact_id}`}>
            <Icon name="contacts" size={14} />
            {d.main_contact_name}
          </Link>
          <span className="fact">
            Closes <span className="num">{formatDate(d.close_date)}</span> {late && <LateTag />}
          </span>
        </div>
        {!d.main_contact_in_organization && (
          <p className="notice" role="alert">
            <Icon name="alert" size={16} />
            Main contact is no longer at this organization. Edit the deal to choose a new one.
          </p>
        )}
      </section>

      <div className="row row-2-3">
        <section className="panel" aria-labelledby="deal-details">
          <div className="panel-head">
            <h2 id="deal-details">Details</h2>
          </div>
          <div className="field" style={{ marginBottom: 18 }}>
            <span className="label" id="stage-label">
              Stage
            </span>
            <div className="stage-select" role="group" aria-labelledby="stage-label">
              {stages.stages.map((s) => {
                const color = stageColor(s.id);
                const current = s.id === d.stage;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={current}
                    disabled={save.isPending}
                    style={current ? { background: color.bg, color: color.fg } : undefined}
                    onClick={() => changeStage(s.id)}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
          <dl className="details">
            <dt>Value</dt>
            <dd className="num">{formatMoney(d.value)}</dd>
            <dt>Probability</dt>
            <dd className="num">{formatPercent(d.probability)}</dd>
            <dt>Expected revenue</dt>
            <dd className="num" data-testid="expected-revenue">
              {formatMoney(expectedCents(d))}
            </dd>
            <dt>Close date</dt>
            <dd>
              <span className="num">{formatDate(d.close_date)}</span> {late && <LateTag />}
            </dd>
            <dt>Organization</dt>
            <dd>
              <Link to={`/organizations/${d.organization_id}`}>{d.organization_name}</Link>
            </dd>
            <dt>Main contact</dt>
            <dd>
              <Link to={`/contacts/${d.main_contact_id}`}>{d.main_contact_name}</Link>
            </dd>
          </dl>
        </section>
        <section aria-labelledby="deal-timeline" className="stack-gap" style={{ gap: 12 }}>
          <div className="panel-head" style={{ margin: 0, alignItems: "center" }}>
            <h2 id="deal-timeline" style={{ fontSize: 17 }}>
              Timeline
            </h2>
            <button type="button" className="btn btn-primary" onClick={() => setActivityForm({ open: true, activity: null })}>
              <Icon name="plus" size={16} />
              Log activity
            </button>
          </div>
          {activities.data && (
            <Timeline activities={activities.data} context="deal" today={today} onEdit={(activity) => setActivityForm({ open: true, activity })} />
          )}
        </section>
      </div>

      <DealForm open={editing} deal={d} onClose={() => setEditing(false)} onSaved={reopenToast} />
      <ActivityForm
        open={activityForm.open}
        activity={activityForm.activity}
        target={{ deal_id: d.id }}
        onClose={() => setActivityForm({ open: false, activity: null })}
      />
      <DeleteRecord type="deal" id={d.id} open={deleting} onClose={() => setDeleting(false)} onDeleted={() => navigate("/deals")} />
    </>
  );
}
