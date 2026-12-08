import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Field } from "../../components/Field";
import { FormDialog } from "../../components/FormDialog";
import { RecordPicker } from "../../components/RecordPicker";
import { todayIso } from "../../lib/dates";
import { STAGES, STAGE_NAMES, isOpen } from "../deals";
import {
  useContacts,
  useMeta,
  useOrganizations,
  useSaveDeal,
  type ContactDetail,
  type ContactRow,
  type Deal,
  type Meta,
  type OrganizationDetail,
  type OrganizationRow,
  type Stage,
} from "../queries";
import { ContactForm } from "./ContactForm";
import { OrganizationForm } from "./OrganizationForm";
import { link } from "./links";
import { showSaveError } from "./server-errors";
import { useCloseIfUnreadable } from "./useCloseIfUnreadable";

const VALUE_MESSAGE = "Enter a whole number of dollars, zero or more";
const PROBABILITY_MESSAGE = "Enter a whole number from 0 to 100";

const FUTURE_CLOSE = "A won or lost deal can't have a close date in the future";

/** A link that's set can't be cleared, but one left blank by a delete can stay blank. */
function blankAllowed(record: Deal | undefined, link: "organization_id" | "main_contact_id") {
  return record !== undefined && record[link] === null;
}

function dealSchema(record?: Deal) {
  return z
    .object({
      name: z.string().trim().min(1, "Enter a name"),
      organization_id: link(blankAllowed(record, "organization_id"), "Choose an organization"),
      main_contact_id: link(blankAllowed(record, "main_contact_id"), "Choose a main contact"),
      stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
      value: z
        .string()
        .transform((text) => text.replace(/[$,\s]/g, ""))
        .pipe(z.string().regex(/^\d+$/, VALUE_MESSAGE))
        .transform(Number),
      probability: z
        .string()
        .trim()
        .regex(/^\d+$/, PROBABILITY_MESSAGE)
        .transform(Number)
        .pipe(z.number().max(100, PROBABILITY_MESSAGE)),
      close_date: z.string().min(1, "Choose a close date"),
    })
    .refine((deal) => isOpen(deal.stage) || deal.close_date <= todayIso(), {
      path: ["close_date"],
      message: FUTURE_CLOSE,
    });
}

type Input = z.input<ReturnType<typeof dealSchema>>;
type Output = z.output<ReturnType<typeof dealSchema>>;

type Props = {
  record?: Deal;
  defaultStage?: Stage;
  defaultOrganizationId?: number;
  defaultContactId?: number;
  onClose: () => void;
  onSaved?: (saved: Deal) => void;
};

/** The form's starting values need these, and it only reads them once. */
export function DealForm(props: Props) {
  const meta = useMeta();
  const contacts = useContacts();
  const organizations = useOrganizations();
  useCloseIfUnreadable([meta, contacts, organizations], props.onClose);

  if (!meta.data || !contacts.data || !organizations.data) return null;
  return <LoadedDealForm {...props} meta={meta.data} contacts={contacts.data} organizations={organizations.data} />;
}

type LoadedProps = Props & { meta: Meta; contacts: ContactRow[]; organizations: OrganizationRow[] };

function usualProbability(meta: Meta, stage: Stage) {
  return meta.stages.find((item) => item.key === stage)?.probability;
}

function startStage({ record, defaultStage }: Props): Stage {
  return record?.stage ?? defaultStage ?? "new";
}

/** A new deal takes the organization it was added from, or that of the contact it was added from. */
function startOrganization({ defaultOrganizationId, defaultContactId, contacts }: LoadedProps) {
  return defaultOrganizationId ?? contacts.find((contact) => contact.id === defaultContactId)?.organization_id ?? null;
}

function defaultValues(props: LoadedProps): Input {
  const { record } = props;
  if (record) {
    return {
      name: record.name,
      organization_id: record.organization_id,
      main_contact_id: record.main_contact_id,
      stage: record.stage,
      value: String(record.value),
      probability: String(record.probability),
      close_date: record.close_date,
    };
  }
  const stage = startStage(props);
  return {
    name: "",
    organization_id: startOrganization(props),
    main_contact_id: props.defaultContactId ?? null,
    stage,
    value: "",
    probability: String(usualProbability(props.meta, stage) ?? ""),
    close_date: isOpen(stage) ? "" : todayIso(),
  };
}

/**
 * The contacts at the chosen organization, or every contact when none is chosen.
 * The chosen contact stays in the list even when it works somewhere else.
 */
function contactChoices(contacts: ContactRow[], organizationId: number | null, contactId: number | null) {
  const choice = (contact: ContactRow) => ({ id: contact.id, name: contact.name, hint: contact.organization_name });
  const narrowed =
    organizationId === null ? contacts : contacts.filter((contact) => contact.organization_id === organizationId);
  const choices = narrowed.map(choice);
  const selected = contacts.find((contact) => contact.id === contactId);
  if (selected && !choices.some((option) => option.id === selected.id)) choices.push(choice(selected));
  return choices;
}

type Adding = { kind: "organization" | "contact"; name: string };

/** The form for a record added from one of the pickers, on top of this one. */
function AddLinked({
  adding,
  organizationId,
  onClose,
  onOrganization,
  onContact,
}: {
  adding: Adding | null;
  organizationId: number | null;
  onClose: () => void;
  onOrganization: (saved: OrganizationDetail) => void;
  onContact: (saved: ContactDetail) => void;
}) {
  if (adding?.kind === "organization") {
    return <OrganizationForm defaultName={adding.name} onClose={onClose} onSaved={onOrganization} />;
  }
  if (adding?.kind === "contact") {
    return (
      <ContactForm
        defaultName={adding.name}
        defaultOrganizationId={organizationId}
        onClose={onClose}
        onSaved={onContact}
      />
    );
  }
  return null;
}

function LoadedDealForm(props: LoadedProps) {
  const { record, onClose, onSaved, meta, contacts, organizations } = props;
  const save = useSaveDeal(record?.id);
  const [adding, setAdding] = useState<Adding | null>(null);

  const lastStage = useRef<Stage>(startStage(props));
  const lastOpenDate = useRef(record?.close_date ?? "");

  const {
    register,
    handleSubmit,
    control,
    setError,
    getValues,
    setValue,
    clearErrors,
    formState: { errors },
  } = useForm<Input, unknown, Output>({
    resolver: zodResolver(dealSchema(record)),
    defaultValues: defaultValues(props),
  });

  const organizationId = useWatch({ control, name: "organization_id" });
  const contactId = useWatch({ control, name: "main_contact_id" });

  const contactOptions = useMemo(
    () => contactChoices(contacts, organizationId, contactId),
    [contacts, organizationId, contactId],
  );

  function chooseOrganization(id: number) {
    setValue("organization_id", id);
    clearErrors("organization_id");
  }

  /** Choosing a contact before an organization fills in the contact's organization too. */
  function chooseContact(id: number, contactOrganizationId: number | null | undefined) {
    setValue("main_contact_id", id);
    clearErrors("main_contact_id");
    if (organizationId === null && contactOrganizationId) chooseOrganization(contactOrganizationId);
  }

  function changeStage(stage: Stage) {
    const backToStart = record?.stage === stage;
    const probability = backToStart ? record.probability : usualProbability(meta, stage);
    if (probability !== undefined) setValue("probability", String(probability), { shouldValidate: true });

    // The date only changes on the way into or out of Won and Lost. Moving between
    // open stages leaves it alone, along with anything typed into it.
    const leaving = lastStage.current;
    lastStage.current = stage;
    if (isOpen(leaving) && isOpen(stage)) return;
    if (isOpen(leaving)) lastOpenDate.current = getValues("close_date");
    const closed = backToStart ? record.close_date : todayIso();
    setValue("close_date", isOpen(stage) ? lastOpenDate.current : closed);
    clearErrors("close_date");
  }

  async function submit(values: Output) {
    try {
      const saved = await save.mutateAsync(values);
      toast.success("Deal saved.");
      onSaved?.(saved);
      onClose();
    } catch (error) {
      showSaveError(error, { setError, getValues });
    }
  }

  const stageField = register("stage");
  const organizationPlaceholder = blankAllowed(record, "organization_id") ? "None" : "Choose an organization";
  const contactPlaceholder = blankAllowed(record, "main_contact_id") ? "None" : "Choose a main contact";

  return (
    <FormDialog
      title={record ? "Edit deal" : "Add deal"}
      submitLabel="Save deal"
      pending={save.isPending}
      onClose={onClose}
      onSubmit={handleSubmit(submit)}
    >
      <Field label="Name" htmlFor="deal-name" error={errors.name?.message}>
        <input id="deal-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-3.5">
        <Field label="Organization" htmlFor="deal-organization" error={errors.organization_id?.message}>
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <RecordPicker
                id="deal-organization"
                label="Organization"
                noun="organization"
                value={field.value}
                options={organizations}
                placeholder={organizationPlaceholder}
                invalid={!!errors.organization_id}
                onChange={(id) => {
                  field.onChange(id);
                  clearErrors("organization_id");
                }}
                onAdd={(name) => setAdding({ kind: "organization", name })}
              />
            )}
          />
        </Field>
        <Field label="Main contact" htmlFor="deal-contact" error={errors.main_contact_id?.message}>
          <RecordPicker
            id="deal-contact"
            label="Main contact"
            noun="contact"
            value={contactId}
            options={contactOptions}
            placeholder={contactPlaceholder}
            invalid={!!errors.main_contact_id}
            onChange={(id) => chooseContact(id, contacts.find((contact) => contact.id === id)?.organization_id)}
            onAdd={(name) => setAdding({ kind: "contact", name })}
          />
        </Field>
        <Field label="Stage" htmlFor="deal-stage" error={errors.stage?.message}>
          <select
            id="deal-stage"
            className="input"
            {...stageField}
            onChange={(event) => {
              void stageField.onChange(event);
              changeStage(event.target.value as Stage);
            }}
          >
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_NAMES[stage]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Value" htmlFor="deal-value" error={errors.value?.message}>
          <input
            id="deal-value"
            inputMode="numeric"
            className="input num"
            aria-invalid={!!errors.value}
            {...register("value")}
          />
        </Field>
        <Field label="Probability" htmlFor="deal-probability" error={errors.probability?.message}>
          <input
            id="deal-probability"
            inputMode="numeric"
            className="input num"
            aria-invalid={!!errors.probability}
            {...register("probability")}
          />
        </Field>
        <Field label="Close date" htmlFor="deal-close-date" error={errors.close_date?.message}>
          <input
            id="deal-close-date"
            type="date"
            className="input num"
            aria-invalid={!!errors.close_date}
            {...register("close_date")}
          />
        </Field>
      </div>
      <AddLinked
        adding={adding}
        organizationId={organizationId}
        onClose={() => setAdding(null)}
        onOrganization={(saved) => chooseOrganization(saved.id)}
        onContact={(saved) => chooseContact(saved.id, saved.organization_id)}
      />
    </FormDialog>
  );
}
