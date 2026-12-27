import { screen } from "@testing-library/react";

import { renderScreen } from "../../test-utils";
import { ContactLink } from "./ContactLink";

test("a contact links to its page", () => {
  renderScreen(<ContactLink id={7} name="Ann Archer" />);
  expect(screen.getByRole("link", { name: "Ann Archer" })).toHaveAttribute("href", "/contacts/7");
});

test("a missing contact shows the gap message instead of a link", () => {
  renderScreen(<ContactLink id={null} name={null} />);
  expect(screen.getByText("No main contact")).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

test("the gap message can be changed", () => {
  renderScreen(<ContactLink id={3} name={null} gap="Contact deleted" />);
  expect(screen.getByText("Contact deleted")).toBeInTheDocument();
});
