import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";

import { showServerError } from "../../shared/forms";
import { Button } from "../../shared/ui/Button";
import { Dialog, DialogActions } from "../../shared/ui/Dialog";
import { Field } from "../../shared/ui/Field";
import { useSaveOrganization, type Organization } from "./api";
import { organizationSchema, type OrganizationValues } from "./schema";

const INDUSTRIES = [
  "Fintech",
  "Healthcare",
  "Logistics",
  "Retail",
  "Manufacturing",
  "Education",
  "Media",
  "Professional services",
  "Software",
  "Energy",
];

const blank: OrganizationValues = { name: "", website: "", industry: "", notes: "" };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization | null;
  onSaved?: (org: Organization) => void;
};

export function OrganizationForm({ open, onOpenChange, organization, onSaved }: Props) {
  const save = useSaveOrganization();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: blank,
  });

  useEffect(() => {
    if (open) {
      reset(
        organization
          ? {
              name: organization.name,
              website: organization.website ?? "",
              industry: organization.industry ?? "",
              notes: organization.notes ?? "",
            }
          : blank,
      );
    }
  }, [open, organization, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      const saved = await save.mutateAsync({ id: organization?.id, values });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      showServerError(error, setError, "organization");
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={organization ? "Edit organization" : "New organization"}>
      <form onSubmit={submit} noValidate autoComplete="off">
        <div style={{ display: "grid", gap: 16, marginTop: 16 }}>
          <Field label="Name" htmlFor="org-name" required error={errors.name?.message}>
            <input id="org-name" className="input" aria-invalid={!!errors.name} {...register("name")} />
          </Field>
          <Field label="Website" htmlFor="org-website" error={errors.website?.message}>
            <input
              id="org-website"
              className="input"
              placeholder="acme.com"
              aria-invalid={!!errors.website}
              {...register("website")}
            />
          </Field>
          <Field label="Industry" htmlFor="org-industry" error={errors.industry?.message}>
            <input
              id="org-industry"
              className="input"
              list="industries"
              aria-invalid={!!errors.industry}
              {...register("industry")}
            />
            <datalist id="industries">
              {INDUSTRIES.map((i) => (
                <option key={i} value={i} />
              ))}
            </datalist>
          </Field>
          <Field label="Notes" htmlFor="org-notes" error={errors.notes?.message}>
            <textarea id="org-notes" className="textarea" aria-invalid={!!errors.notes} {...register("notes")} />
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
