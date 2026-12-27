import { activitySchema } from "./schema";

const base = {
  type: "call",
  description: "Called",
  occurred_at: "2026-12-26T10:00",
  contact_id: "5",
  deal_id: "",
  follow_up_date: "",
};
const issues = (value: object) => {
  const r = activitySchema.safeParse(value);
  return r.success ? [] : r.error.issues.map((i) => [i.path.join("."), i.message]);
};

describe("activitySchema", () => {
  it("accepts a contact alone, turning blanks into null", () => {
    const r = activitySchema.parse(base);
    expect(r).toMatchObject({ contact_id: 5, deal_id: null, follow_up_date: null });
  });

  it("accepts a deal alone", () => {
    expect(activitySchema.parse({ ...base, contact_id: "", deal_id: "3" })).toMatchObject({
      contact_id: null,
      deal_id: 3,
    });
  });

  it("can't be saved with neither a contact nor a deal", () => {
    expect(issues({ ...base, contact_id: "" })).toEqual([["deal_id", "Choose a contact or a deal"]]);
  });

  it("needs a description, and rejects a blank one", () => {
    expect(issues({ ...base, description: "   " })).toEqual([["description", "This field is required"]]);
  });

  it("limits the description length", () => {
    expect(issues({ ...base, description: "x".repeat(5001) }).length).toBe(1);
  });

  it("keeps a follow-up date", () => {
    expect(activitySchema.parse({ ...base, follow_up_date: "2027-01-05" }).follow_up_date).toBe("2027-01-05");
  });
});
