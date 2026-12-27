import { isOpenStage } from "../deals/stages";

type PickableDeal = { id: number; organization_id: number | null; contact_id: number | null; stage: string };

/**
 * Which deals an activity on a contact can be logged against (concern 5): the deals they are
 * the main contact on, then the open deals at their organization. Closed deals at the
 * organization are left out. No deal appears twice.
 */
export function dealPicker<D extends PickableDeal>(
  contact: { id: number; organization_id: number | null },
  deals: D[],
): D[] {
  const mine = deals.filter((d) => d.contact_id === contact.id);
  const seen = new Set(mine.map((d) => d.id));
  const atOrganization =
    contact.organization_id === null
      ? []
      : deals.filter((d) => d.organization_id === contact.organization_id && isOpenStage(d.stage) && !seen.has(d.id));
  return [...mine, ...atOrganization];
}
