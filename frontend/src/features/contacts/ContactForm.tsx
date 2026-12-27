import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { showServerError } from "../../shared/forms";
import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { Field } from "../../shared/ui/Field";
import { useOrganizations } from "../organizations/api";
import { useSaveContact, type Contact } from "./api";
import { STATUS_LABELS } from "./StatusBadge";
import { contactSchema, STATUSES, type ContactValues } from "./schema";

const blank: ContactValues = { name: "", email: "", organization_id: "", phone: "", job_title: "", status: "lead" };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact | null;
  /** Fills in the organization of a new contact. */
  organizationId?: number;
  onSaved?: (contact: Contact) => void;
};

export function ContactForm({ open, onOpenChange, contact, organizationId, onSaved }: Props) {
  const save = useSaveContact();
  const organizations = useOrganizations();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: blank,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      contact
        ? {
            name: contact.name,
            email: contact.email ?? "",
            organization_id: contact.organization_id ?? "",
            phone: contact.phone ?? "",
            job_title: contact.job_title ?? "",
            status: contact.status,
          }
        : { ...blank, organization_id: organizationId ?? "" },
    );
  }, [open, contact, organizationId, reset]);

  // A select can only show a value it has an option for, so put the organization back once the list arrives.
  const orgOptionKey = (organizations.data ?? []).map((o) => o.id).join(",");
  useEffect(() => {
    if (!open) return;
    setValue("organization_id", getValues("organization_id"));
  }, [open, orgOptionKey, setValue, getValues]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: contact?.id, values });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      showServerError(error, setError, "contact");
    }
  });

  const gap = contact && contact.organization_id === null ? "No organization. Choose one to save." : undefined;
  const missingEmail = contact && !contact.email ? "No email. Enter one to save." : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={contact ? "Edit contact" : "New contact"}>
      <form onSubmit={submit} noValidate autoComplete="off">
        <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
          <Field label="Name" htmlFor="contact-name" required error={errors.name?.message}>
            <input id="contact-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
          </Field>
          <Field label="Email" htmlFor="contact-email" required error={errors.email?.message} gap={missingEmail}>
            <input
              id="contact-email"
              className="input"
              type="email"
              aria-invalid={!!errors.email}
              {...register("email")}
            />
          </Field>
          <Field label="Organization" htmlFor="contact-org" required error={errors.organization_id?.message} gap={gap}>
            <select
              id="contact-org"
              className="select"
              aria-invalid={!!errors.organization_id}
              {...register("organization_id")}
            >
              <option value="">Choose an organization</option>
              {organizations.data?.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <Field label="Job title" htmlFor="contact-title" error={errors.job_title?.message}>
              <input
                id="contact-title"
                className="input"
                aria-invalid={!!errors.job_title}
                {...register("job_title")}
              />
            </Field>
            <Field label="Phone" htmlFor="contact-phone" error={errors.phone?.message}>
              <input
                id="contact-phone"
                className="input"
                type="tel"
                aria-invalid={!!errors.phone}
                {...register("phone")}
              />
            </Field>
          </div>
          <Field label="Status" htmlFor="contact-status" required error={errors.status?.message}>
            <select id="contact-status" className="select" {...register("status")}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <DialogActions>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            Save
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
