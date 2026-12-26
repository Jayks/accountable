import { QueryClient } from "@tanstack/react-query";

export class ApiError extends Error {
  status: number;
  /** A message per field, from a 422. A message that belongs to no field is under `_form`. */
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

type Detail = { loc: (string | number)[]; msg: string };

export async function api<T = unknown>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  if (response.status === 204) return undefined as T;
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    /* not JSON */
  }
  if (response.ok) return payload as T;

  const detail = (payload as { detail?: unknown } | null)?.detail;
  if (response.status === 422 && Array.isArray(detail)) {
    const fieldErrors: Record<string, string> = {};
    for (const item of detail as Detail[]) {
      const field = item.loc.length > 1 ? String(item.loc[item.loc.length - 1]) : "_form";
      fieldErrors[field] ??= item.msg;
    }
    throw new ApiError(422, "Some fields need attention", fieldErrors);
  }
  throw new ApiError(response.status, typeof detail === "string" ? detail : `Request failed (${response.status})`);
}

export const queryClient = new QueryClient({
  // staleTime 0: a screen shows what it has cached at once and reloads it as it opens, so a change made
  // elsewhere, such as `npm run seed` in another terminal, shows the next time a screen loads (R1.3).
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 0 } },
});

/** After a save, move or delete: every active query refetches, so every screen agrees. */
export function refetchAfterChange(): Promise<void> {
  return queryClient.invalidateQueries();
}

/** A record id from the URL: plain digits, or null when it can't name a record (`/contacts/abc`). */
export function recordId(param: string | undefined): number | null {
  return param !== undefined && /^\d{1,15}$/.test(param) ? Number(param) : null;
}
