import { z } from "zod";

import { dateField, idField, optionalText, requiredText, TEXT_MAX, wholeNumber } from "../../shared/validators";

export const dealSchema = z.object({
  name: requiredText(),
  organization_id: idField(),
  contact_id: idField(),
  stage: z.enum(["new", "qualified", "proposal", "negotiation", "won", "lost"]),
  value: wholeNumber(0, 100_000_000),
  probability: wholeNumber(0, 100),
  close_date: dateField(),
  lost_reason: optionalText(TEXT_MAX),
});

export type DealValues = z.input<typeof dealSchema>;
