import type { ReactNode } from "react";
import { SidePanel } from "../SidePanel";

/** A side panel holding a form, with Save (Sea Green) and Cancel (plain text) at the bottom. */
export function FormPanel({
  open,
  onClose,
  title,
  formId,
  saveLabel,
  busy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  formId: string;
  saveLabel: string;
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn btn-plain" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : saveLabel}
          </button>
        </>
      }
    >
      {children}
    </SidePanel>
  );
}

export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <span className="field-hint">{hint}</span>}
      {error && (
        <span className="field-error" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Props for an input that has an error message under it. */
export function invalidProps(id: string, error?: string) {
  return { id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
}
