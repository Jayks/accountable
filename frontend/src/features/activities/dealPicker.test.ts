import { dealPicker } from "./dealPicker";

const deal = (id: number, organization_id: number | null, contact_id: number | null, stage: string) => ({
  id,
  organization_id,
  contact_id,
  stage,
});

describe("dealPicker", () => {
  const contact = { id: 1, organization_id: 10 };

  it("lists the contact's own deals first, then open deals at their organization", () => {
    const deals = [deal(1, 10, 2, "proposal"), deal(2, 10, 1, "qualified"), deal(3, 99, 1, "new")];
    expect(dealPicker(contact, deals).map((d) => d.id)).toEqual([2, 3, 1]);
  });

  it("leaves out closed deals at the organization, but keeps the contact's own closed ones", () => {
    const deals = [deal(1, 10, 2, "won"), deal(2, 10, 2, "lost"), deal(3, 10, 1, "won"), deal(4, 10, 2, "new")];
    expect(dealPicker(contact, deals).map((d) => d.id)).toEqual([3, 4]);
  });

  it("never lists a deal twice", () => {
    const deals = [deal(1, 10, 1, "new")];
    expect(dealPicker(contact, deals)).toHaveLength(1);
  });

  it("with no organization, offers only their own deals", () => {
    const deals = [deal(1, null, 1, "new"), deal(2, 10, 2, "new")];
    expect(dealPicker({ id: 1, organization_id: null }, deals).map((d) => d.id)).toEqual([1]);
  });
});
