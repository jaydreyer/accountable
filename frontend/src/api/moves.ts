/** P5: the optimistic deal move, saved through the move queue one at a time. */
import { useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "../components/Toast";
import { api, errorMessage } from "../lib/api";
import { addDays } from "../lib/dates";
import { createMoveQueue, type MoveQueue } from "../lib/moveQueue";
import { applyMove } from "../lib/pipeline";
import { DEALS_KEY, invalidateRecords } from "./queries";
import { useStages } from "./stages";
import type { Deal, StageId } from "./types";

export interface DealMove {
  before: Deal;
  stage: StageId;
  position?: number;
}

export function useMoveDeal({ today, onSaved }: { today: string; onSaved?: (saved: Deal, before: Deal) => void }) {
  const queryClient = useQueryClient();
  const stages = useStages();
  const { show } = useToast();
  const pending = useRef(new Map<string, number>());
  const queue = useRef<MoveQueue<DealMove> | null>(null);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  if (queue.current === null) {
    queue.current = createMoveQueue<DealMove>(
      (move) =>
        api<Deal>(`/deals/${move.before.id}`, {
          method: "PATCH",
          body: stages.isOpen(move.stage) && move.position !== undefined ? { stage: move.stage, position: move.position } : { stage: move.stage },
        }),
      {
        onSaved: (result, move) => {
          const saved = result as Deal;
          const left = (pending.current.get(saved.id) ?? 1) - 1;
          pending.current.set(saved.id, left);
          if (left === 0) {
            queryClient.setQueryData<Deal[]>(DEALS_KEY, (old) => old?.map((d) => (d.id === saved.id ? saved : d)));
          }
          onSavedRef.current?.(saved, move.before);
        },
        onFailure: (error, move) => {
          pending.current.clear();
          show(`Couldn't move ${move.before.name}: ${errorMessage(error)} The board has been reloaded.`, "error");
          void queryClient.invalidateQueries({ queryKey: DEALS_KEY });
        },
        onIdle: () => {
          void invalidateRecords(queryClient);
        },
      },
    );
  }

  return useCallback(
    (deal: Deal, stage: StageId, position?: number) => {
      void queryClient.cancelQueries({ queryKey: ["deals"] });
      const moved = applyMove(deal, stage, position, stages, today, addDays);
      queryClient.setQueryData<Deal[]>(DEALS_KEY, (old) => old?.map((d) => (d.id === deal.id ? moved : d)));
      pending.current.set(deal.id, (pending.current.get(deal.id) ?? 0) + 1);
      return queue.current!.enqueue({ before: deal, stage, position });
    },
    [queryClient, stages, today],
  );
}
