import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, refetchAfterChange } from "../../shared/api";
import type { Deal } from "../deals/api";

export type Status = "lead" | "qualified" | "customer";

export type Contact = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  organization_name: string | null;
  status: Status;
};

export type ContactDetail = Contact & { deals: Deal[] };

export const useContacts = () => useQuery({ queryKey: ["contacts"], queryFn: () => api<Contact[]>("/contacts") });

export const useContact = (id: number, enabled = true) =>
  useQuery({ queryKey: ["contacts", id], queryFn: () => api<ContactDetail>(`/contacts/${id}`), enabled });

export function useSaveContact() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: unknown }) =>
      api<Contact>(id ? `/contacts/${id}` : "/contacts", { method: id ? "PUT" : "POST", body: values }),
    onSuccess: async () => {
      toast.success("Contact saved");
      await refetchAfterChange();
    },
  });
}
