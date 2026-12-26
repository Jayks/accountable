import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";

import { ApiError } from "./api";

/** Show a server 422 next to each field. Anything else becomes a toast. */
export function showServerError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, what: string) {
  if (error instanceof ApiError && error.status === 422) {
    let shown = false;
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (field === "_form") continue;
      setError(field as Path<T>, { type: "server", message });
      shown = true;
    }
    if (shown) return;
  }
  toast.error(`Couldn't save the ${what}. Try again.`);
}
