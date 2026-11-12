"use client";
import { useMutation, useQuery } from "@tanstack/react-query";
import type { DoorInputDto } from "@/contracts";
import { approveDoor, createDoor, deleteDoor, getDoors, updateDoor } from "@/services/doors.service";
import { queryKeys } from "./query-keys";
import { useInvalidateProject } from "./use-projects";

export function useDoors(projectId: string) {
  return useQuery({ queryKey: queryKeys.doors(projectId), queryFn: ({ signal }) => getDoors(projectId, signal) });
}

/** Doors feed costing and quotation previews too, so refresh those along with the schedule. */
function useInvalidateDoors(projectId: string) {
  const invalidate = useInvalidateProject();
  return () =>
    invalidate(projectId, queryKeys.doors(projectId), queryKeys.costing(projectId), queryKeys.quotationPreview(projectId));
}

export function useSaveDoor(projectId: string) {
  const invalidate = useInvalidateDoors(projectId);
  return useMutation({
    mutationFn: async (v: { doorId?: string; input: DoorInputDto }): Promise<void> => {
      if (v.doorId) await updateDoor(projectId, v.doorId, v.input);
      else await createDoor(projectId, v.input);
    },
    onSuccess: invalidate,
  });
}

export function useDeleteDoor(projectId: string) {
  const invalidate = useInvalidateDoors(projectId);
  return useMutation({ mutationFn: (doorId: string) => deleteDoor(projectId, doorId), onSuccess: invalidate });
}

export function useApproveDoor(projectId: string) {
  const invalidate = useInvalidateDoors(projectId);
  return useMutation({ mutationFn: (doorId: string) => approveDoor(projectId, doorId), onSuccess: invalidate });
}
