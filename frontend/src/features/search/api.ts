import { useQuery } from "@tanstack/react-query";

import { api } from "../../shared/api";
import type { StageKey } from "../deals/stages";

export type SearchResults = {
  organizations: { id: number; name: string; industry: string | null }[];
  contacts: { id: number; name: string; organization_name: string | null }[];
  deals: { id: number; name: string; stage: StageKey; value: number; organization_name: string | null }[];
};

export const useSearch = (q: string) =>
  useQuery({
    queryKey: ["search", q],
    queryFn: () => api<SearchResults>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q.length > 0,
    staleTime: 0,
  });
