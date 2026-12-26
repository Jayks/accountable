import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";

import { addDaysISO, todayISO } from "../../shared/format";
import { showServerError } from "../../shared/forms";
import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { Field } from "../../shared/ui/Field";
import { useContacts } from "../contacts/api";
import { useOrganizations } from "../organizations/api";
import { useSaveDeal, type Deal } from "./api";
import { LostReasonDialog } from "./LostReasonDialog";
import { dealSchema, type DealValues } from "./schema";
import { STAGES, usualProbability, type StageKey } from "./stages";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal | null;
  /** For a new deal: the column it was added from, or the organization or contact it belongs to. */
  defaults?: { stage?: StageKey; organization_id?: number; contact_id?: number };
  onSaved?: (deal: Deal) => void;
};

function initialValues(deal: Deal | null | undefined, defaults: Props["defaults"]): DealValues {
  if (deal) {
    return {
      name: deal.name,
      organization_id: deal.organization_id ?? "",
      contact_id: deal.contact_id ?? "",
      stage: deal.stage,
      value: String(deal.value),
      probability: String(deal.probability),
      close_date: deal.close_date,
      lost_reason: deal.lost_reason ?? "",
    };
  }
  const stage = defaults?.stage ?? "new";
  return {
    name: "",
    organization_id: defaults?.organization_id ?? "",
    contact_id: defaults?.contact_id ?? "",
    stage,
    value: "",
    probability: String(usualProbability(stage)),
    close_date: addDaysISO(todayISO(), 30),
    lost_reason: "",
  };
}

export function DealForm({ open, onOpenChange, deal, defaults, onSaved }: Props) {
  const save = useSaveDeal();
  const organizations = useOrganizations();
  const contacts = useContacts();
  const [showAll, setShowAll] = useState(false);
  const [askLost, setAskLost] = useState(false);

  const { register, handleSubmit, reset, setError, setValue, getValues, watch, formState: { errors } } = useForm<DealValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: initialValues(deal, defaults),
  });

  useEffect(() => {
    if (!open) return;
    const values = initialValues(deal, defaults);
    reset(values);
    // A main contact at another organization is allowed, so show everyone when that is the case.
    const contact = contacts.data?.find((c) => c.id === Number(values.contact_id));
    setShowAll(!!deal && !!contact && contact.organization_id !== deal.organization_id);
    setAskLost(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal, defaults?.stage, defaults?.organization_id, defaults?.contact_id, reset]);

  const stage = watch("stage");
  const organizationId = watch("organization_id");

  const contactsAt = (org: string | number) => (contacts.data ?? []).filter((c) => String(c.organization_id) === String(org));
  const contactOptions = showAll ? (contacts.data ?? []) : organizationId === "" ? [] : contactsAt(organizationId);

  // A main contact at another organization: show everyone once the contacts list arrives, if it came late.
  useEffect(() => {
    if (!open || !deal || !contacts.data) return;
    const contact = contacts.data.find((c) => String(c.id) === String(getValues("contact_id")));
    if (contact && contact.organization_id !== Number(getValues("organization_id"))) setShowAll(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal, !!contacts.data]);

  // A select can only show a value it has an option for, so put the values back whenever the options change.
  const orgOptionKey = (organizations.data ?? []).map((o) => o.id).join(",");
  const contactOptionKey = contactOptions.map((c) => c.id).join(",");
  useEffect(() => {
    if (!open) return;
    setValue("organization_id", getValues("organization_id"));
    setValue("contact_id", getValues("contact_id"));
  }, [open, orgOptionKey, contactOptionKey, setValue, getValues]);

  /** Switching "Show all contacts" off drops a chosen contact who isn't at the deal's organization. */
  const onShowAllChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked;
    setShowAll(next);
    const current = getValues("contact_id");
    if (!next && current !== "" && !contactsAt(getValues("organization_id")).some((c) => String(c.id) === String(current))) {
      setValue("contact_id", "");
    }
  };

  const orgField = register("organization_id");
  const stageField = register("stage");

  const onOrganizationChange = (event: ChangeEvent<HTMLSelectElement>) => {
    orgField.onChange(event);
    const current = getValues("contact_id");
    if (!showAll && current !== "" && !contactsAt(event.target.value).some((c) => String(c.id) === String(current))) {
      setValue("contact_id", "");
    }
  };

  /** Changing the stage replaces the probability with the stage's usual one, and Won or Lost fills in today (C19, C23). */
  const applyStage = (next: StageKey, lostReason = "") => {
    setValue("stage", next);
    setValue("probability", String(usualProbability(next)));
    if (next === "won" || next === "lost") setValue("close_date", todayISO());
    setValue("lost_reason", next === "lost" ? lostReason : "");
  };

  const onStageChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value as StageKey;
    if (next === "lost") {
      event.target.value = getValues("stage"); // stays put until "Mark as lost" (C24)
      setAskLost(true);
    } else {
      stageField.onChange(event);
      applyStage(next);
    }
  };

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: deal?.id, values });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      showServerError(error, setError, "deal");
    }
  });

  const orgGap = deal && deal.organization_id === null ? "No organization. Choose one to save." : undefined;
  const contactGap = deal && deal.contact_id === null ? "No main contact. Choose one to save." : undefined;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} title={deal ? "Edit deal" : "New deal"} size="lg">
        <form onSubmit={submit} noValidate autoComplete="off">
          <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
            <Field label="Name" htmlFor="deal-name" required error={errors.name?.message}>
              <input id="deal-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
            </Field>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Field label="Organization" htmlFor="deal-org" required error={errors.organization_id?.message} gap={orgGap}>
                <select id="deal-org" className="select" aria-invalid={!!errors.organization_id} {...orgField} onChange={onOrganizationChange}>
                  <option value="">Choose an organization</option>
                  {organizations.data?.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Main contact" htmlFor="deal-contact" required error={errors.contact_id?.message} gap={contactGap}>
                <select id="deal-contact" className="select" aria-invalid={!!errors.contact_id} {...register("contact_id")}>
                  <option value="">{showAll || organizationId !== "" ? "Choose a contact" : "Choose an organization first"}</option>
                  {contactOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: -8, fontSize: 13 }}>
              <input type="checkbox" role="switch" checked={showAll} onChange={onShowAllChange} />
              Show all contacts
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Field label="Stage" htmlFor="deal-stage" required error={errors.stage?.message}>
                <select id="deal-stage" className="select" {...stageField} onChange={onStageChange}>
                  {STAGES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Close date" htmlFor="deal-close" required error={errors.close_date?.message}>
                <input id="deal-close" className="input" type="date" aria-invalid={!!errors.close_date} {...register("close_date")} />
              </Field>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Field label="Value (USD)" htmlFor="deal-value" required error={errors.value?.message}>
                <input id="deal-value" className="input" inputMode="numeric" aria-invalid={!!errors.value} {...register("value")} />
              </Field>
              <Field label="Probability (%)" htmlFor="deal-probability" required error={errors.probability?.message}>
                <input id="deal-probability" className="input" inputMode="numeric" aria-invalid={!!errors.probability} {...register("probability")} />
              </Field>
            </div>
            {stage === "lost" && (
              <Field label="Lost reason" htmlFor="deal-lost" error={errors.lost_reason?.message}>
                <textarea id="deal-lost" className="textarea" aria-invalid={!!errors.lost_reason} {...register("lost_reason")} />
              </Field>
            )}
          </div>
          <DialogActions>
            <Button onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={save.isPending}>
              Save
            </Button>
          </DialogActions>
        </form>
      </Dialog>
      <LostReasonDialog
        open={askLost}
        initialReason={getValues("lost_reason") ?? ""}
        onCancel={() => setAskLost(false)}
        onConfirm={(reason) => {
          applyStage("lost", reason);
          setAskLost(false);
        }}
      />
    </>
  );
}
