import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { useEffect, useEffectEvent, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";

import { showServerError } from "../../shared/forms";
import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { Field } from "../../shared/ui/Field";
import { useContacts } from "../contacts/api";
import { useDeals } from "../deals/api";
import { useSaveActivity, type ActivityEntry } from "./api";
import { dealPicker } from "./dealPicker";
import styles from "./activities.module.css";
import { activitySchema, TYPES, type ActivityPayload, type ActivityValues } from "./schema";

const TYPE_LABELS = { note: "Note", call: "Call", email: "Email" } as const;
const nowLocal = () => format(new Date(), "yyyy-MM-dd'T'HH:mm");

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editing an activity from a timeline. */
  activity?: ActivityEntry | null;
  /** Logging from a contact or a deal page. A deal brings its main contact along (R6.2). */
  from?: { contactId?: number; dealId?: number };
};

export function ActivityForm({ open, onOpenChange, activity, from }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={activity ? "Edit activity" : "Log activity"}>
      {/* The form mounts each time the dialog opens, so it starts from the activity or the page it was logged from. */}
      <ActivityFormBody activity={activity} from={from} onClose={() => onOpenChange(false)} />
    </Dialog>
  );
}

type BodyProps = Pick<Props, "activity" | "from"> & { onClose: () => void };

function initialValues(activity: ActivityEntry | null | undefined) {
  if (activity) {
    return {
      type: activity.type,
      description: activity.description,
      occurred_at: activity.at.slice(0, 16),
      follow_up_date: activity.follow_up_date ?? "",
    };
  }
  return { type: "note" as const, description: "", occurred_at: nowLocal(), follow_up_date: "" };
}

function ActivityFormBody({ activity, from, onClose }: BodyProps) {
  const save = useSaveActivity();
  const contacts = useContacts();
  const deals = useDeals();

  /** The contact and deal the form starts with. A deal's main contact is only known once the deals list is here. */
  const startingLinks = () => {
    if (activity) return { contact_id: activity.contact?.id ?? "", deal_id: activity.deal?.id ?? "" };
    const deal = from?.dealId ? deals.data?.find((d) => d.id === from.dealId) : undefined;
    return { contact_id: from?.contactId ?? deal?.contact_id ?? "", deal_id: from?.dealId ?? "" };
  };

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, dirtyFields },
  } = useForm<ActivityValues, unknown, ActivityPayload>({
    resolver: zodResolver(activitySchema),
    defaultValues: { ...initialValues(activity), ...startingLinks() },
  });

  // A select can only show a value it has an option for, so when the contacts or deals list arrives,
  // put the starting contact and deal back. Only those two fields, and only if they haven't been
  // changed, so nothing typed in the meantime is lost.
  const restoreLinks = useEffectEvent(() => {
    const links = startingLinks();
    for (const name of ["contact_id", "deal_id"] as const) {
      if (!dirtyFields[name]) setValue(name, links[name]);
    }
  });
  const hasDeals = !!deals.data;
  const hasContacts = !!contacts.data;
  useEffect(() => restoreLinks(), [hasDeals, hasContacts]);

  const [type, contactId, dealId] = useWatch({ control, name: ["type", "contact_id", "deal_id"] });

  const contact = contacts.data?.find((c) => c.id === Number(contactId));
  const dealOptions = useMemo(() => {
    const all = deals.data ?? [];
    const list = contact ? dealPicker(contact, all) : all.filter((d) => d.stage !== "won" && d.stage !== "lost");
    const chosen = all.find((d) => String(d.id) === String(dealId));
    return chosen && !list.some((d) => d.id === chosen.id) ? [chosen, ...list] : list;
  }, [deals.data, contact, dealId]);

  const submit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync({ id: activity?.id, values });
      onClose();
    } catch (error) {
      showServerError(error, setError, "activity");
    }
  });

  return (
    <form onSubmit={submit} noValidate autoComplete="off">
      <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
        <div role="radiogroup" aria-label="Type" className={styles.types}>
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              className={styles.type}
              onClick={() => setValue("type", t, { shouldDirty: true })}
            >
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        <Field label="Description" htmlFor="act-description" required error={errors.description?.message}>
          <textarea
            id="act-description"
            className="textarea"
            aria-invalid={!!errors.description}
            {...register("description")}
          />
        </Field>
        <Field label="Date and time" htmlFor="act-when" required error={errors.occurred_at?.message}>
          <input
            id="act-when"
            className="input"
            type="datetime-local"
            aria-invalid={!!errors.occurred_at}
            {...register("occurred_at")}
          />
        </Field>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <Field label="Contact" htmlFor="act-contact" error={errors.contact_id?.message}>
            <select id="act-contact" className="select" {...register("contact_id")}>
              <option value="">No contact</option>
              {contacts.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Deal" htmlFor="act-deal" error={errors.deal_id?.message}>
            <select id="act-deal" className="select" aria-invalid={!!errors.deal_id} {...register("deal_id")}>
              <option value="">No deal</option>
              {dealOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label="Follow up on"
          htmlFor="act-follow"
          hint="Optional. It shows on the dashboard until it is marked done."
          error={errors.follow_up_date?.message}
        >
          <input id="act-follow" className="input" type="date" {...register("follow_up_date")} />
        </Field>
      </div>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
