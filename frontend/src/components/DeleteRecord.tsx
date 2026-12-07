/** The delete confirmation for organizations, contacts and deals, with counts from the preview (D1–D3, T5). */
import { Link } from "react-router";
import { useDelete, useDeletionPreview } from "../api/queries";
import type { DeletionPreview } from "../api/types";
import { errorMessage } from "../lib/api";
import { listWords, plural } from "../lib/words";
import { ConfirmDelete } from "./ConfirmDelete";
import { useToast } from "./Toast";

type RecordType = "organization" | "contact" | "deal";
const PATHS = { organization: "organizations", contact: "contacts", deal: "deals" } as const;

export function deleteWording(preview: DeletionPreview): { title: string; body: string; button: string } {
  const { counts, name } = preview;
  if (preview.record_type === "organization") {
    const linked = [counts.contacts && plural(counts.contacts, "contact"), counts.deals && plural(counts.deals, "deal")].filter(Boolean) as string[];
    const parts = linked.length ? `${name}, its ${listWords(linked)}` : name;
    const activities = counts.activities ? `, and their ${plural(counts.activities, "activity", "activities")}` : "";
    const kept = counts.activities_kept_on_deals
      ? ` ${plural(counts.activities_kept_on_deals, "activity", "activities")} on other organizations' deals ${counts.activities_kept_on_deals === 1 ? "stays" : "stay"} on those deals.`
      : "";
    return {
      title: `Delete ${name}?`,
      body: `This deletes ${parts}${activities}.${kept} This can't be undone.`,
      button: linked.length ? `Delete organization, ${listWords(linked)}` : "Delete organization",
    };
  }
  if (preview.record_type === "contact") {
    const deleted = counts.activities ? ` and their ${plural(counts.activities, "activity", "activities")}` : "";
    const kept = counts.activities_kept_on_deals
      ? ` ${plural(counts.activities_kept_on_deals, "activity", "activities")} also on deals ${counts.activities_kept_on_deals === 1 ? "stays" : "stay"} on those deals.`
      : "";
    return {
      title: `Delete ${name}?`,
      body: `This deletes ${name}${deleted}.${kept} This can't be undone.`,
      button: counts.activities ? `Delete contact and ${plural(counts.activities, "activity", "activities")}` : "Delete contact",
    };
  }
  const activities = counts.activities
    ? ` and its ${plural(counts.activities, "activity", "activities")}, including its stage changes`
    : "";
  return {
    title: `Delete ${name}?`,
    body: `This deletes ${name}${activities}. This can't be undone.`,
    button: counts.activities ? `Delete deal and ${plural(counts.activities, "activity", "activities")}` : "Delete deal",
  };
}

export function DeleteRecord({
  type,
  id,
  open,
  onClose,
  onDeleted,
}: {
  type: RecordType;
  id: string | null;
  open: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const preview = useDeletionPreview(type, open ? id : null);
  const remove = useDelete(PATHS[type]);
  const { show } = useToast();
  const data = preview.data;

  if (!open) return null;
  if (!data) {
    return (
      <ConfirmDelete open={open} onClose={onClose} title="Checking what this deletes…" confirmLabel="Delete" onConfirm={() => {}} canConfirm={false}>
        <p>{preview.isError ? errorMessage(preview.error) : "One moment."}</p>
      </ConfirmDelete>
    );
  }

  if (!data.can_delete) {
    const intro =
      data.record_type === "contact"
        ? `${data.name} is the main contact of ${data.blocking_deals.length === 1 ? "this deal" : "these deals"}. Change the main contact first, then delete.`
        : `A contact at ${data.name} is the main contact of deals at another organization. Change those deals first, then delete.`;
    return (
      <ConfirmDelete open={open} onClose={onClose} title={`Can't delete ${data.name} yet`} confirmLabel="" onConfirm={() => {}} canConfirm={false}>
        <p>{intro}</p>
        <ul>
          {data.blocking_deals.map((deal) => (
            <li key={deal.id}>
              <Link to={`/deals/${deal.id}`} onClick={onClose}>
                {deal.name}
              </Link>
            </li>
          ))}
        </ul>
      </ConfirmDelete>
    );
  }

  const wording = deleteWording(data);
  return (
    <ConfirmDelete
      open={open}
      onClose={onClose}
      title={wording.title}
      confirmLabel={wording.button}
      busy={remove.isPending}
      onConfirm={async () => {
        try {
          // Leave the record's page before the delete lands, so nothing asks for the deleted record.
          onDeleted?.();
          await remove.mutateAsync(data.record_id);
          show(`Deleted ${data.name}`);
          onClose();
        } catch (error) {
          show(errorMessage(error), "error");
        }
      }}
    >
      <p>{wording.body}</p>
    </ConfirmDelete>
  );
}
