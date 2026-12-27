import { render, screen } from "@testing-library/react";

import { mockApi } from "../test-utils";
import { App } from "./App";

afterEach(() => window.history.pushState({}, "", "/"));

test("the app routes by the browser's address", async () => {
  mockApi({ "GET /api/contacts": [] });
  window.history.pushState({}, "", "/contacts");
  render(<App />);
  expect(await screen.findByRole("heading", { level: 1, name: "Contacts" })).toBeInTheDocument();
  expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
});

test("an unknown address in the browser shows Page not found", () => {
  mockApi({});
  window.history.pushState({}, "", "/nowhere");
  render(<App />);
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
});
