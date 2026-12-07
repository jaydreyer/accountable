/** G6: a 422 from the server shows next to the field it names; anything else is a toast. */
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError, errorMessage } from "./api";

export function applyServerError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
  toast: (message: string, tone?: "info" | "error") => void,
): void {
  if (error instanceof ApiError && error.status === 422) {
    const byField = error.fieldErrors;
    const known = Object.keys(byField).filter((f) => fields.includes(f));
    if (known.length > 0) {
      known.forEach((field, i) =>
        setError(field as Path<T>, { type: "server", message: byField[field] }, { shouldFocus: i === 0 }),
      );
      return;
    }
  }
  toast(errorMessage(error), "error");
}
