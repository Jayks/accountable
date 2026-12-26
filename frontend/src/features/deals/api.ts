import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, refetchAfterChange } from "../../shared/api";
import { stageLabel, type StageKey } from "./stages";

export type Deal = {
  id: number;
  name: string;
  organization_id: number | null;
  organization_name: string | null;
  contact_id: number | null;
  contact_name: string | null;
  stage: StageKey;
  value: number;
  probability: number;
  expected_revenue: number;
  close_date: string;
  lost_reason: string | null;
  position: number;
  late: boolean;
};

export const useDeals = () => useQuery({ queryKey: ["deals"], queryFn: () => api<Deal[]>("/deals") });

export const useDeal = (id: number, enabled = true) =>
  useQuery({ queryKey: ["deals", id], queryFn: () => api<Deal>(`/deals/${id}`), enabled });

export function useSaveDeal() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: unknown }) =>
      api<Deal>(id ? `/deals/${id}` : "/deals", { method: id ? "PUT" : "POST", body: values }),
    onSuccess: async () => {
      toast.success("Deal saved");
      await refetchAfterChange();
    },
  });
}

export type MoveBody = { stage: StageKey; index: number; lost_reason?: string };

export const moveDeal = (id: number, body: MoveBody) => api<Deal>(`/deals/${id}/move`, { method: "POST", body });

export function useMoveDeal() {
  return useMutation({
    mutationFn: ({ id, ...body }: MoveBody & { id: number }) => moveDeal(id, body),
    onSuccess: async (deal) => {
      toast.success(`Deal moved to ${stageLabel(deal.stage)}`);
      await refetchAfterChange();
    },
    onError: () => toast.error("Couldn't move the deal. Try again."),
  });
}
