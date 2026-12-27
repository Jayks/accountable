import { screen } from "@testing-library/react";

import { renderScreen } from "../test-utils";
import { NotFound } from "./NotFound";

test("an unknown address says so and links back to the dashboard", () => {
  renderScreen(<NotFound />, { route: "/nowhere" });
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Go to the dashboard" })).toHaveAttribute("href", "/");
});
