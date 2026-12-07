/** Timelines (R4, R5): white cards with type icons, newest first. */
import { useState } from "react";
import { Link } from "react-router";
import { useDelete, useSave } from "../api/queries";
import type { Activity } from "../api/types";
import { errorMessage } from "../lib/api";
import { isOverdue, newerFirst } from "../lib/dates";
import { formatDate, formatDateTime } from "../lib/format";
import { ConfirmDelete } from "./ConfirmDelete";
import { Icon } from "./Icon";
import { LateTag } from "./LateTag";
import { useToast } from "./Toast";

const TYPE_LABELS: Record<string, string> = { note: "Note", call: "Call", email: "Email", stage_change: "Stage change" };

export function sortNewestFirst(activities: Activity[]): Activity[] {
  return [...activities].sort(
    (a, b) => newerFirst(a.occurred_at, b.occurred_at) || newerFirst(a.created_at, b.created_at),
  );
}

export function Timeline({
  activities,
  context,
  today,
  onEdit,
}: {
  activities: Activity[];
  context: "contact" | "deal";
  today: string;
  onEdit: (activity: Activity) => void;
}) {
  const save = useSave<Activity>("activities");
  const remove = useDelete("activities");
  const { show } = useToast();
  const [deleting, setDeleting] = useState<Activity | null>(null);

  if (activities.length === 0) return <p className="empty-line">Nothing logged yet.</p>;

  return (
    <>
      <ol className="timeline" aria-label="Timeline">
        {sortNewestFirst(activities).map((a) => {
          const editable = a.type !== "stage_change";
          const overdue = isOverdue(a.follow_up_date, a.is_follow_up_done, today);
          return (
            <li key={a.id} className="tl-card" data-testid="timeline-entry">
              <span className={`tl-icon ${a.type}`}>
                <Icon name={a.type} size={16} label={TYPE_LABELS[a.type]} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div className="tl-desc">{a.description}</div>
                <div className="tl-meta">
                  <time dateTime={a.occurred_at} className="num">
                    {formatDateTime(a.occurred_at)}
                  </time>
                  {context === "contact" && a.deal_id && <Link to={`/deals/${a.deal_id}`}>{a.deal_name}</Link>}
                  {context === "deal" && a.contact_id && <Link to={`/contacts/${a.contact_id}`}>{a.contact_name}</Link>}
                  {a.follow_up_date && (
                    <span className="tl-follow">
                      {overdue && <LateTag label="Overdue" />}
                      <span>
                        Follow-up <span className="num">{formatDate(a.follow_up_date)}</span>
                      </span>
                      <label className="tl-follow">
                        <input
                          type="checkbox"
                          className="check"
                          checked={a.is_follow_up_done}
                          onChange={async (event) => {
                            try {
                              await save.mutateAsync({ id: a.id, body: { is_follow_up_done: event.target.checked } });
                            } catch (error) {
                              show(errorMessage(error), "error");
                            }
                          }}
                        />
                        Done
                      </label>
                    </span>
                  )}
                </div>
              </div>
              {editable ? (
                <div className="tl-actions">
                  <button type="button" className="btn btn-plain btn-small" aria-label={`Edit “${a.description}”`} onClick={() => onEdit(a)}>
                    <Icon name="edit" size={15} />
                  </button>
                  <button type="button" className="btn btn-plain btn-small" aria-label={`Delete “${a.description}”`} onClick={() => setDeleting(a)}>
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ol>
      <ConfirmDelete
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title="Delete this activity?"
        confirmLabel="Delete activity"
        busy={remove.isPending}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await remove.mutateAsync(deleting.id);
            show("Deleted the activity");
            setDeleting(null);
          } catch (error) {
            show(errorMessage(error), "error");
          }
        }}
      >
        <p>“{deleting?.description}” will be removed from every timeline. This can't be undone.</p>
      </ConfirmDelete>
    </>
  );
}
