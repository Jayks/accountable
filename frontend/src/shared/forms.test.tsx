import { render, screen } from "@testing-library/react";
import { Toaster } from "sonner";

import { ApiError } from "./api";
import { showServerError } from "./forms";

type Values = { name: string; email: string };

beforeEach(() => {
  render(<Toaster />);
});

test("a 422 puts each message next to its field", () => {
  const setError = vi.fn();
  showServerError<Values>(
    new ApiError(422, "Some fields need attention", { name: "Name is required", email: "Not an email" }),
    setError,
    "contact",
  );
  expect(setError).toHaveBeenCalledWith("name", { type: "server", message: "Name is required" });
  expect(setError).toHaveBeenCalledWith("email", { type: "server", message: "Not an email" });
  expect(screen.queryByText(/Couldn't save/)).toBeNull();
});

test("a 422 message that belongs to no field becomes a toast", async () => {
  const setError = vi.fn();
  showServerError<Values>(new ApiError(422, "Bad", { _form: "Something is off" }), setError, "contact");
  expect(setError).not.toHaveBeenCalled();
  expect(await screen.findByText("Couldn't save the contact. Try again.")).toBeInTheDocument();
});

test("a field message is shown and a form-level one alongside it is skipped", () => {
  const setError = vi.fn();
  showServerError<Values>(new ApiError(422, "Bad", { _form: "Off", name: "Too long" }), setError, "deal");
  expect(setError).toHaveBeenCalledOnce();
  expect(setError).toHaveBeenCalledWith("name", { type: "server", message: "Too long" });
});

test("any other failure becomes a toast naming what was being saved", async () => {
  const setError = vi.fn();
  showServerError<Values>(new ApiError(500, "boom"), setError, "organization");
  expect(await screen.findByText("Couldn't save the organization. Try again.")).toBeInTheDocument();
  expect(setError).not.toHaveBeenCalled();
});

test("an error that isn't from the API also becomes a toast", async () => {
  const setError = vi.fn();
  showServerError<Values>(new TypeError("Failed to fetch"), setError, "deal");
  expect(await screen.findByText("Couldn't save the deal. Try again.")).toBeInTheDocument();
});
