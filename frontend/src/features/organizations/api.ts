import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, refetchAfterChange } from "../../shared/api";
import type { Contact } from "../contacts/api";
import type { Deal } from "../deals/api";

export type Organization = {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  open_deal_count: number;
  open_value: number;
};

export type OrganizationDetail = Organization & { contacts: Contact[]; deals: Deal[]; open_expected: number };

export const useOrganizations = () =>
  useQuery({ queryKey: ["organizations"], queryFn: () => api<Organization[]>("/organizations") });

export const useOrganization = (id: number, enabled = true) =>
  useQuery({
    queryKey: ["organizations", id],
    queryFn: () => api<OrganizationDetail>(`/organizations/${id}`),
    enabled,
  });

export function useSaveOrganization() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: unknown }) =>
      api<Organization>(id ? `/organizations/${id}` : "/organizations", { method: id ? "PUT" : "POST", body: values }),
    onSuccess: async () => {
      toast.success("Organization saved");
      await refetchAfterChange();
    },
  });
}
