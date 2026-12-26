import { z } from "zod";

import { emailField, idField, optionalText, phoneField, requiredText } from "../../shared/validators";

export const STATUSES = ["lead", "qualified", "customer"] as const;

export const contactSchema = z.object({
  name: requiredText(),
  email: emailField(),
  organization_id: idField(),
  phone: phoneField(),
  job_title: optionalText(),
  status: z.enum(STATUSES),
});

export type ContactValues = z.input<typeof contactSchema>;
