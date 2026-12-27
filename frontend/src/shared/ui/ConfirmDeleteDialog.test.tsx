import { render, screen } from "@testing-library/react";

import { ConfirmDeleteDialog, consequenceLines } from "./ConfirmDeleteDialog";

test("an organization lists contacts and deals, with the counts", () => {
  expect(consequenceLines("organization", { contacts: 4, deals: 3 })).toEqual([
    "4 contacts and 3 deals will be left with no organization.",
    "This can't be undone.",
  ]);
});

test("only the lines that apply are shown", () => {
  expect(consequenceLines("organization", { contacts: 1, deals: 0 })).toEqual([
    "1 contact will be left with no organization.",
    "This can't be undone.",
  ]);
  expect(consequenceLines("organization", { contacts: 0, deals: 0 })).toEqual(["This can't be undone."]);
  expect(consequenceLines("contact", { deals: 2, activities: 5 })).toEqual([
    "2 deals will be left with no main contact.",
    "5 activities will be deleted because they're linked to nothing else.",
    "This can't be undone.",
  ]);
  expect(consequenceLines("deal", { activities: 1 })).toEqual([
    "1 activity will be deleted because they're linked to nothing else.",
    "This can't be undone.",
  ]);
  expect(consequenceLines("deal", { activities: 0 })).toEqual(["This can't be undone."]);
});

test("the dialog names the record", () => {
  render(
    <ConfirmDeleteDialog
      open
      onOpenChange={() => {}}
      kind="organization"
      name="Northwind Freight"
      preview={{ contacts: 4, deals: 3 }}
      onConfirm={() => {}}
    />,
  );
  expect(screen.getByRole("dialog", { name: "Delete Northwind Freight?" })).toBeInTheDocument();
  expect(screen.getByText("4 contacts and 3 deals will be left with no organization.")).toBeInTheDocument();
  expect(screen.queryByText(/activities/)).toBeNull();
});

test("a preview that failed says so, and Delete stays off", () => {
  render(
    <ConfirmDeleteDialog
      open
      onOpenChange={() => {}}
      kind="contact"
      name="Priya"
      preview={undefined}
      error="This contact no longer exists."
      onConfirm={() => {}}
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent("This contact no longer exists.");
  expect(screen.queryByText("Checking what this affects…")).toBeNull();
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});
