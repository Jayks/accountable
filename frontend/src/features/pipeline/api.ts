import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError, refetchAfterChange } from "../../shared/api";
import { todayISO } from "../../shared/format";
import { moveDeal, type Deal, type MoveBody } from "../deals/api";
import { moveCard } from "./board";

const KEY = ["board-move"];

/**
 * A move made on the board. The board changes at once; the moves share one scope, so they reach
 * the server one at a time in the order they were made; and everything is refetched only when the
 * last pending move has settled, so a quick second move never snaps back (spec: optimistic updates).
 * A failed move shows its error, and the refetch puts the card back.
 */
export function useBoardMove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    scope: { id: "board-moves" },
    mutationFn: ({ id, ...body }: MoveBody & { id: number }) => moveDeal(id, body),
    onMutate: async ({ id, stage, index, lost_reason }) => {
      await queryClient.cancelQueries({ queryKey: ["deals"] });
      queryClient.setQueryData<Deal[]>(["deals"], (old) => old && moveCard(old, id, stage, index, todayISO(), lost_reason));
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? `Couldn't move the deal: ${error.message}` : "Couldn't move the deal. Try again.");
    },
    onSettled: async () => {
      if (queryClient.isMutating({ mutationKey: KEY }) === 1) await refetchAfterChange();
    },
  });
}
