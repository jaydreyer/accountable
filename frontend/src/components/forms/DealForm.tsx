import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useContacts, useOrganizations, useSave } from "../../api/queries";
import { useStages } from "../../api/stages";
import type { Deal, StageId } from "../../api/types";
import { addDays, today } from "../../lib/dates";
import { applyServerError } from "../../lib/formErrors";
import { useToast } from "../Toast";
import { Field, FormPanel, invalidProps } from "./FormPanel";

export const dealSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  organization_id: z.string().min(1, "Choose an organization"),
  main_contact_id: z.string().min(1, "Choose a main contact"),
  stage: z.string().min(1, "Choose a stage"),
  value: z
    .string()
    .trim()
    .min(1, "Value is required")
    .refine((v) => !Number.isNaN(Number(v)), "Enter the value as a number")
    .refine((v) => Number(v) >= 0, "Value must be 0 or more"),
  probability: z
    .string()
    .trim()
    .min(1, "Probability is required")
    .refine((v) => Number.isInteger(Number(v)), "Enter a whole number")
    .refine((v) => Number(v) >= 0 && Number(v) <= 100, "Probability must be between 0 and 100"),
  close_date: z.string().min(1, "Close date is required"),
});
type Values = z.infer<typeof dealSchema>;
const FIELDS = ["name", "organization_id", "main_contact_id", "stage", "value", "probability", "close_date"] as const;

export interface DealDefaults {
  stage?: StageId;
  organization_id?: string;
  main_contact_id?: string;
}

export function DealForm({
  open,
  onClose,
  deal,
  defaults,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  deal?: Deal | null;
  defaults?: DealDefaults;
  onSaved?: (deal: Deal, previous: Deal | null) => void;
}) {
  const stages = useStages();
  const save = useSave<Deal>("deals");
  const organizations = useOrganizations();
  const contacts = useContacts();
  const { show } = useToast();

  const initial = (): Values => {
    const stage = deal?.stage ?? defaults?.stage ?? stages.openIds[0];
    return {
      name: deal?.name ?? "",
      organization_id: deal?.organization_id ?? defaults?.organization_id ?? "",
      // S7: a main contact who has left the organization isn't offered, so it must be chosen again.
      main_contact_id: deal ? (deal.main_contact_in_organization ? deal.main_contact_id : "") : (defaults?.main_contact_id ?? ""),
      stage,
      value: deal ? String(deal.value.amount / 100) : "",
      probability: String(deal?.probability ?? stages.defaultProbability(stage)),
      close_date: deal?.close_date ?? addDays(today(), 30),
    };
  };

  const { register, handleSubmit, reset, setError, setValue, watch, formState } = useForm<Values>({
    resolver: zodResolver(dealSchema),
    defaultValues: initial(),
  });
  useEffect(() => {
    if (open) reset(initial());
    // Only when the panel opens, so a background refetch never wipes what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const organizationId = watch("organization_id");
  const offered = useMemo(
    () => (contacts.data ?? []).filter((c) => c.organization_id === organizationId),
    [contacts.data, organizationId],
  );
  const errors = formState.errors;

  const organizationField = register("organization_id");
  const stageField = register("stage");

  const onSubmit = handleSubmit(async (values) => {
    const body = {
      name: values.name,
      organization_id: values.organization_id,
      main_contact_id: values.main_contact_id,
      stage: values.stage,
      value: { amount: Math.round(Number(values.value) * 100), currency: "USD" },
      probability: Number(values.probability),
      close_date: values.close_date,
    };
    try {
      const saved = await save.mutateAsync({ id: deal?.id, body });
      show(deal ? `Saved ${saved.name}` : `Added ${saved.name}`);
      onSaved?.(saved, deal ?? null);
      onClose();
    } catch (error) {
      applyServerError(error, setError, FIELDS, show);
    }
  });

  return (
    <FormPanel
      open={open}
      onClose={onClose}
      title={deal ? "Edit deal" : "Add deal"}
      formId="deal-form"
      saveLabel={deal ? "Save" : "Add deal"}
      busy={save.isPending}
    >
      <form id="deal-form" className="form" onSubmit={onSubmit} noValidate>
        <Field id="deal-name" label="Name" error={errors.name?.message}>
          <input {...invalidProps("deal-name", errors.name?.message)} {...register("name")} autoFocus />
        </Field>
        <Field id="deal-org" label="Organization" error={errors.organization_id?.message}>
          <select
            {...invalidProps("deal-org", errors.organization_id?.message)}
            {...organizationField}
            onChange={(event) => {
              organizationField.onChange(event);
              setValue("main_contact_id", ""); // S7: the main contact must be from this organization
            }}
          >
            <option value="">Choose an organization</option>
            {(organizations.data ?? []).map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="deal-contact"
          label="Main contact"
          error={errors.main_contact_id?.message}
          hint={organizationId ? undefined : "Choose the organization first"}
        >
          <select
            {...invalidProps("deal-contact", errors.main_contact_id?.message)}
            {...register("main_contact_id")}
            disabled={!organizationId}
          >
            <option value="">{offered.length || !organizationId ? "Choose a main contact" : "This organization has no contacts yet"}</option>
            {offered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="deal-stage" label="Stage" error={errors.stage?.message}>
          <select
            {...invalidProps("deal-stage", errors.stage?.message)}
            {...stageField}
            onChange={(event) => {
              stageField.onChange(event);
              setValue("probability", String(stages.defaultProbability(event.target.value))); // S2
            }}
          >
            {stages.stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="field-row">
          <Field id="deal-value" label="Value (USD)" error={errors.value?.message}>
            <div className="money-input">
              <span aria-hidden="true">$</span>
              <input inputMode="decimal" {...invalidProps("deal-value", errors.value?.message)} {...register("value")} />
            </div>
          </Field>
          <Field id="deal-probability" label="Probability (%)" error={errors.probability?.message}>
            <input inputMode="numeric" {...invalidProps("deal-probability", errors.probability?.message)} {...register("probability")} />
          </Field>
        </div>
        <Field
          id="deal-close"
          label="Close date"
          error={errors.close_date?.message}
          hint="Expected while open; the actual date once won or lost"
        >
          <input type="date" {...invalidProps("deal-close", errors.close_date?.message)} {...register("close_date")} />
        </Field>
      </form>
    </FormPanel>
  );
}
