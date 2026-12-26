import { z } from "zod";

import { idOrBlank, requiredText, TEXT_MAX } from "../../shared/validators";

export const TYPES = ["note", "call", "email"] as const;

export const activitySchema = z
  .object({
    type: z.enum(TYPES),
    description: requiredText(TEXT_MAX),
    occurred_at: z.string().min(1, "This field is required"),
    contact_id: idOrBlank(),
    deal_id: idOrBlank(),
    follow_up_date: z.string(),
  })
  .superRefine((value, ctx) => {
    if (value.contact_id === null && value.deal_id === null) {
      ctx.addIssue({ code: "custom", path: ["deal_id"], message: "Choose a contact or a deal" });
    }
  })
  .transform((value) => ({ ...value, follow_up_date: value.follow_up_date === "" ? null : value.follow_up_date }));

export type ActivityValues = z.input<typeof activitySchema>;
export type ActivityPayload = z.output<typeof activitySchema>;
