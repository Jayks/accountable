import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError, refetchAfterChange } from "../../shared/api";
import { todayISO } from "../../shared/format";
import { moveDeal, type Deal, type MoveBody } from "../deals/api";
import { moveCard, moveTracker, rollbackMove } from "./board";

const KEY = ["board-move"];
const moves = moveTracker();

/**
 * A move made on the board. The board changes at once; the moves share one scope, so they reach
 * the server one at a time in the order they were made; and everything is refetched only when the
 * last pending move has settled, so a quick second move never snaps back (spec: optimistic updates).
 * A failed move shows its error and puts its card back at once, keeping any later moves; when the
 * same card has moved again since, it is left where that later move put it.
 */
export function useBoardMove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    scope: { id: "board-moves" },
    mutationFn: ({ id, ...body }: MoveBody & { id: number }) => moveDeal(id, body),
    onMutate: async ({ id, stage, index, lost_reason }) => {
      const move = moves.start(id); // before any await, so moves are numbered in the order they were made
      await queryClient.cancelQueries({ queryKey: ["deals"] });
      const before = queryClient.getQueryData<Deal[]>(["deals"]);
      queryClient.setQueryData<Deal[]>(
        ["deals"],
        (old) => old && moveCard(old, id, stage, index, todayISO(), lost_reason),
      );
      return { before, move };
    },
    onError: (error, { id }, context) => {
      const before = context?.before;
      if (before && moves.isLatest(id, context.move))
        queryClient.setQueryData<Deal[]>(["deals"], (now) => now && rollbackMove(now, before, id, todayISO()));
      toast.error(
        error instanceof ApiError ? `Couldn't move the deal: ${error.message}` : "Couldn't move the deal. Try again.",
      );
    },
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey: KEY }) === 1) await refetchAfterChange();
    },
  });
}
