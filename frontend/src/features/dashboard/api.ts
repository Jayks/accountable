import { useQuery } from "@tanstack/react-query";

import { api } from "../../shared/api";
import type { TimelineEntry } from "../activities/api";
import type { StageKey } from "../deals/stages";

export type Ref = { id: number; name: string } | null;
export type Month = { month: string; won_count: number; won_value: number; lost_count: number };
export type FollowUp = {
  activity_id: number;
  date: string;
  overdue: boolean;
  description: string;
  contact: Ref;
  deal: Ref;
  organization: Ref;
};

export type Dashboard = {
  open: {
    count: number;
    value: number;
    expected: number;
    late_count: number;
    by_stage: { stage: StageKey; count: number; value: number }[];
  };
  won_this_month: { count: number; value: number; last_month_value: number };
  win_rate: number | null;
  won_12: number;
  lost_12: number;
  months: Month[];
  funnel: { stage: StageKey; count: number; value: number }[];
  follow_ups: FollowUp[];
  recent: TimelineEntry[];
};

export const useDashboard = () =>
  useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/dashboard"), staleTime: 0 });
