import { screen } from "@testing-library/react";

import { renderScreen } from "../../test-utils";
import { OrgLink } from "./OrgLink";

test("an organization links to its page", () => {
  renderScreen(<OrgLink id={4} name="Acme" />);
  expect(screen.getByRole("link", { name: "Acme" })).toHaveAttribute("href", "/organizations/4");
});

test("a missing organization says so instead of linking", () => {
  renderScreen(<OrgLink id={null} name={null} />);
  expect(screen.getByText("No organization")).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
