import { expect, test } from "vitest";

import { recordId } from "./api";

test("a record id from the URL is plain digits, or null", () => {
  expect(recordId("42")).toBe(42);
  for (const bad of [undefined, "", "abc", "1.5", "1e3", "0x10", "-1", " 7"]) expect(recordId(bad)).toBeNull();
});
