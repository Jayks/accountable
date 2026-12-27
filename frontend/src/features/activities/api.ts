import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, refetchAfterChange } from "../../shared/api";
import type { StageKey } from "../deals/stages";

export type ActivityType = "note" | "call" | "email";
export type Ref = { id: number; name: string } | null;

export type ActivityEntry = {
  kind: "activity";
  id: number;
  at: string;
  type: ActivityType;
  description: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  overdue: boolean;
  contact: Ref;
  deal: Ref;
  organization: Ref;
};

export type StageChangeEntry = {
  kind: "stage_change";
  id: number;
  at: string;
  text: string;
  from_stage: StageKey;
  to_stage: StageKey;
  lost_reason: string | null;
  contact: null;
  deal: Ref;
  organization: Ref;
};

export type TimelineEntry = ActivityEntry | StageChangeEntry;

/** The saved activity as the API returns it. */
export type Activity = {
  id: number;
  type: ActivityType;
  description: string;
  occurred_at: string;
  contact_id: number | null;
  deal_id: number | null;
  follow_up_date: string | null;
  follow_up_done: boolean;
};

export const useTimeline = (resource: "organizations" | "contacts" | "deals", id: number) =>
  useQuery({
    queryKey: [resource, id, "timeline"],
    queryFn: () => api<TimelineEntry[]>(`/${resource}/${id}/timeline`),
  });

export function useSaveActivity() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: unknown }) =>
      api<Activity>(id ? `/activities/${id}` : "/activities", { method: id ? "PUT" : "POST", body: values }),
    onSuccess: async () => {
      toast.success("Activity saved");
      await refetchAfterChange();
    },
  });
}

export function useDeleteActivity() {
  return useMutation({
    mutationFn: (id: number) => api(`/activities/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      toast.success("Activity deleted");
      await refetchAfterChange();
    },
    onError: () => toast.error("Couldn't delete the activity. Try again."),
  });
}

export function useSetFollowUp() {
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      api(`/activities/${id}/follow-up`, { method: "PATCH", body: { done } }),
    onSuccess: () => refetchAfterChange(),
    onError: () => toast.error("Couldn't update the follow-up. Try again."),
  });
}
