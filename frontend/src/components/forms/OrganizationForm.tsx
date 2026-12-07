import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useSave } from "../../api/queries";
import type { Organization } from "../../api/types";
import { applyServerError } from "../../lib/formErrors";
import { useToast } from "../Toast";
import { Field, FormPanel, invalidProps } from "./FormPanel";

const schema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  website: z.string().trim(),
  industry: z.string().trim(),
  notes: z.string(),
});
type Values = z.infer<typeof schema>;
const FIELDS = ["name", "website", "industry", "notes"] as const;

const toValues = (org?: Organization | null): Values => ({
  name: org?.name ?? "",
  website: org?.website ?? "",
  industry: org?.industry ?? "",
  notes: org?.notes ?? "",
});

export function OrganizationForm({
  open,
  onClose,
  organization,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  organization?: Organization | null;
  onSaved?: (org: Organization) => void;
}) {
  const save = useSave<Organization>("organizations");
  const { show } = useToast();
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(organization),
  });
  useEffect(() => {
    if (open) reset(toValues(organization));
    // Only when the panel opens, so a background refetch never wipes what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const errors = formState.errors;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: organization?.id, body: values });
      show(organization ? `Saved ${saved.name}` : `Added ${saved.name}`);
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
      title={organization ? "Edit organization" : "Add organization"}
      formId="organization-form"
      saveLabel={organization ? "Save" : "Add organization"}
      busy={save.isPending}
    >
      <form id="organization-form" className="form" onSubmit={onSubmit} noValidate>
        <Field id="org-name" label="Name" error={errors.name?.message}>
          <input {...invalidProps("org-name", errors.name?.message)} {...register("name")} autoFocus />
        </Field>
        <Field id="org-website" label="Website" error={errors.website?.message}>
          <input {...invalidProps("org-website", errors.website?.message)} {...register("website")} placeholder="https://" />
        </Field>
        <Field id="org-industry" label="Industry" error={errors.industry?.message}>
          <input {...invalidProps("org-industry", errors.industry?.message)} {...register("industry")} />
        </Field>
        <Field id="org-notes" label="Notes" error={errors.notes?.message}>
          <textarea {...invalidProps("org-notes", errors.notes?.message)} {...register("notes")} />
        </Field>
      </form>
    </FormPanel>
  );
}
