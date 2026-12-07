import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useOrganizations, useSave } from "../../api/queries";
import type { Contact } from "../../api/types";
import { applyServerError } from "../../lib/formErrors";
import { useToast } from "../Toast";
import { Field, FormPanel, invalidProps } from "./FormPanel";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const CONTACT_STATUSES = [
  { id: "lead", label: "Lead" },
  { id: "qualified", label: "Qualified" },
  { id: "customer", label: "Customer" },
] as const;

export const contactSchema = z.object({
  first_name: z.string().trim().min(1, "First name is required"),
  last_name: z.string().trim().min(1, "Last name is required"),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || EMAIL.test(v), "Enter a valid email address"),
  phone: z.string().trim(),
  job_title: z.string().trim(),
  organization_id: z.string().min(1, "Choose an organization"),
  status: z.enum(["lead", "qualified", "customer"]),
});
type Values = z.infer<typeof contactSchema>;
const FIELDS = ["first_name", "last_name", "email", "phone", "job_title", "organization_id", "status"] as const;

const toValues = (contact?: Contact | null, organizationId?: string): Values => ({
  first_name: contact?.first_name ?? "",
  last_name: contact?.last_name ?? "",
  email: contact?.email ?? "",
  phone: contact?.phone ?? "",
  job_title: contact?.job_title ?? "",
  organization_id: contact?.organization_id ?? organizationId ?? "",
  status: contact?.status ?? "lead",
});

export function ContactForm({
  open,
  onClose,
  contact,
  organizationId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  contact?: Contact | null;
  organizationId?: string;
  onSaved?: (contact: Contact) => void;
}) {
  const save = useSave<Contact>("contacts");
  const organizations = useOrganizations();
  const { show } = useToast();
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(contactSchema),
    defaultValues: toValues(contact, organizationId),
  });
  useEffect(() => {
    if (open) reset(toValues(contact, organizationId));
    // Only when the panel opens, so a background refetch never wipes what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const errors = formState.errors;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: contact?.id, body: values });
      show(contact ? `Saved ${saved.full_name}` : `Added ${saved.full_name}`);
      onSaved?.(saved);
      onClose();
    } catch (error) {
      applyServerError(error, setError, FIELDS, show);
    }
  });

  return (
    <FormPanel
      open={open}
      onClose={onClose}
      title={contact ? "Edit contact" : "Add contact"}
      formId="contact-form"
      saveLabel={contact ? "Save" : "Add contact"}
      busy={save.isPending}
    >
      <form id="contact-form" className="form" onSubmit={onSubmit} noValidate>
        <div className="field-row">
          <Field id="contact-first" label="First name" error={errors.first_name?.message}>
            <input {...invalidProps("contact-first", errors.first_name?.message)} {...register("first_name")} autoFocus />
          </Field>
          <Field id="contact-last" label="Last name" error={errors.last_name?.message}>
            <input {...invalidProps("contact-last", errors.last_name?.message)} {...register("last_name")} />
          </Field>
        </div>
        <Field id="contact-org" label="Organization" error={errors.organization_id?.message}>
          <select {...invalidProps("contact-org", errors.organization_id?.message)} {...register("organization_id")}>
            <option value="">Choose an organization</option>
            {(organizations.data ?? []).map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="contact-status" label="Status" error={errors.status?.message}>
          <select {...invalidProps("contact-status", errors.status?.message)} {...register("status")}>
            {CONTACT_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="contact-title" label="Job title" error={errors.job_title?.message}>
          <input {...invalidProps("contact-title", errors.job_title?.message)} {...register("job_title")} />
        </Field>
        <Field id="contact-email" label="Email" error={errors.email?.message}>
          <input type="email" {...invalidProps("contact-email", errors.email?.message)} {...register("email")} />
        </Field>
        <Field id="contact-phone" label="Phone" error={errors.phone?.message}>
          <input type="tel" {...invalidProps("contact-phone", errors.phone?.message)} {...register("phone")} />
        </Field>
      </form>
    </FormPanel>
  );
}
