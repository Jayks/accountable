import { act, screen } from "@testing-library/react";

import { mockApi } from "./test-utils";

test("the entry point renders the app into #root", async () => {
  mockApi({});
  window.history.pushState({}, "", "/nowhere");
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  try {
    await act(async () => {
      await import("./main");
    });
    expect(root).toContainElement(await screen.findByRole("heading", { name: "Page not found" }));
  } finally {
    root.remove();
    window.history.pushState({}, "", "/");
  }
});
