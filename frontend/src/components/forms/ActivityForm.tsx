import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useSave } from "../../api/queries";
import type { Activity } from "../../api/types";
import { isoToLocalInput, localDateTimeInput, localInputToIso } from "../../lib/dates";
import { applyServerError } from "../../lib/formErrors";
import { useToast } from "../Toast";
import { Field, FormPanel, invalidProps } from "./FormPanel";

export const ACTIVITY_TYPES = [
  { id: "note", label: "Note" },
  { id: "call", label: "Call" },
  { id: "email", label: "Email" },
] as const;

export const activitySchema = z.object({
  type: z.enum(["note", "call", "email"]),
  description: z.string().trim().min(1, "Description is required"),
  occurred_at: z.string().min(1, "When it happened is required"),
  follow_up_date: z.string(),
});
type Values = z.infer<typeof activitySchema>;
const FIELDS = ["type", "description", "occurred_at", "follow_up_date"] as const;

/** A1: log or edit a note, call or email, with an optional follow-up date. */
export function ActivityForm({
  open,
  onClose,
  activity,
  target,
}: {
  open: boolean;
  onClose: () => void;
  activity?: Activity | null;
  target?: { contact_id?: string; deal_id?: string };
}) {
  const save = useSave<Activity>("activities");
  const { show } = useToast();
  const initial = (): Values => ({
    type: activity && activity.type !== "stage_change" ? activity.type : "note",
    description: activity?.description ?? "",
    occurred_at: activity ? isoToLocalInput(activity.occurred_at) : localDateTimeInput(),
    follow_up_date: activity?.follow_up_date ?? "",
  });
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(activitySchema),
    defaultValues: initial(),
  });
  useEffect(() => {
    if (open) reset(initial());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const errors = formState.errors;

  const onSubmit = handleSubmit(async (values) => {
    const body = {
      type: values.type,
      description: values.description,
      occurred_at: localInputToIso(values.occurred_at),
      follow_up_date: values.follow_up_date || null,
      ...(activity ? {} : target),
    };
    try {
      await save.mutateAsync({ id: activity?.id, body });
      show(activity ? "Saved the activity" : "Logged the activity");
      onClose();
    } catch (error) {
      applyServerError(error, setError, FIELDS, show);
    }
  });

  return (
    <FormPanel
      open={open}
      onClose={onClose}
      title={activity ? "Edit activity" : "Log activity"}
      formId="activity-form"
      saveLabel={activity ? "Save" : "Log activity"}
      busy={save.isPending}
    >
      <form id="activity-form" className="form" onSubmit={onSubmit} noValidate>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            Type
          </legend>
          <div className="radio-row">
            {ACTIVITY_TYPES.map((t) => (
              <label key={t.id}>
                <input type="radio" value={t.id} {...register("type")} />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <Field id="activity-description" label="Description" error={errors.description?.message}>
          <textarea {...invalidProps("activity-description", errors.description?.message)} {...register("description")} autoFocus />
        </Field>
        <Field id="activity-when" label="When it happened" error={errors.occurred_at?.message}>
          <input type="datetime-local" {...invalidProps("activity-when", errors.occurred_at?.message)} {...register("occurred_at")} />
        </Field>
        <Field id="activity-follow-up" label="Follow-up date (optional)" error={errors.follow_up_date?.message}>
          <input type="date" {...invalidProps("activity-follow-up", errors.follow_up_date?.message)} {...register("follow_up_date")} />
        </Field>
      </form>
    </FormPanel>
  );
}
