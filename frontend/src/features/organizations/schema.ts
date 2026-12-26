import { z } from "zod";

import { optionalText, requiredText, TEXT_MAX, websiteField } from "../../shared/validators";

export const organizationSchema = z.object({
  name: requiredText(),
  website: websiteField(),
  industry: optionalText(),
  notes: optionalText(TEXT_MAX),
});

export type OrganizationValues = z.input<typeof organizationSchema>;
