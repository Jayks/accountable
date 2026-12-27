// Helpers for tests that render whole screens: the app's own query client, a router and a fake backend.
import * as Tooltip from "@radix-ui/react-tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast, Toaster } from "sonner";

import { queryClient } from "./shared/api";

/** A fixed answer, or a function of the request. A function that reads the request needs its parameter typed. */
type Handler = unknown | ((request: { body: unknown; url: URL }) => unknown);

/** What the fake backend answers, keyed by "METHOD /api/path" (no query string), e.g. "GET /api/contacts". */
export type Routes = Record<string, Handler>;

export type ApiCall = { method: string; path: string; search: string; body: unknown };

/** An answer with a status other than 200, such as `respond(422, { detail: [...] })` or `respond(204)`. */
export class Reply {
  constructor(
    readonly status: number,
    readonly body?: unknown,
  ) {}
}
export const respond = (status: number, body?: unknown) => new Reply(status, body);

/**
 * Replaces fetch with a fake backend. An unlisted request answers 404, so a test sees it fail rather than hang.
 * Returns the list of calls made, to check what the screen sent.
 */
export function mockApi(routes: Routes): ApiCall[] {
  const calls: ApiCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const url = new URL(input, "http://localhost");
      const method = init.method ?? "GET";
      const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
      calls.push({ method, path: url.pathname, search: url.search, body });
      const key = `${method} ${url.pathname}`;
      if (!(key in routes)) return new Response(JSON.stringify({ detail: `No fake for ${key}` }), { status: 404 });
      const handler = routes[key];
      const result = typeof handler === "function" ? await handler({ body, url }) : handler;
      const reply = result instanceof Reply ? result : new Reply(200, result);
      if (reply.status === 204) return new Response(null, { status: 204 });
      return new Response(JSON.stringify(reply.body ?? null), {
        status: reply.status,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  return calls;
}

/**
 * Renders `ui` as the app does, at `route`. Give `path` (such as "/contacts/:id") when the screen reads URL params.
 * Uses the app's own query client, so saves that refetch everything behave as they do in the app.
 */
export function renderScreen(ui: ReactElement, { route = "/", path = "*" }: { route?: string; path?: string } = {}) {
  return render(
    <QueryClientProvider client={queryClient}>
      <Tooltip.Provider delayDuration={0}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={<p>Somewhere else</p>} />
          </Routes>
        </MemoryRouter>
        <Toaster />
      </Tooltip.Provider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  queryClient.clear();
  toast.dismiss();
  vi.unstubAllGlobals();
});
