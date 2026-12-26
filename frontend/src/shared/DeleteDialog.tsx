import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError, api, queryClient, refetchAfterChange } from "./api";
import { ConfirmDeleteDialog, type DeletePreview } from "./ui/ConfirmDeleteDialog";

type Props = {
  kind: "organization" | "contact" | "deal";
  /** The API collection: "organizations", "contacts" or "deals". */
  resource: string;
  record: { id: number; name: string } | null;
  onClose: () => void;
  /** Called once the record is gone, before anything refetches: leave its page here. */
  onDeleted?: () => void;
};

/** Delete with a confirmation driven by the backend's delete preview (R9). */
export function DeleteDialog({ kind, resource, record, onClose, onDeleted }: Props) {
  const preview = useQuery({
    queryKey: [resource, record?.id, "delete-preview"],
    queryFn: () => api<DeletePreview>(`/${resource}/${record!.id}/delete-preview`),
    enabled: !!record,
    gcTime: 0,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api(`/${resource}/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, id) => {
      onDeleted?.();
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] === resource && q.queryKey[1] === id });
      toast.success(`${kind[0].toUpperCase()}${kind.slice(1)} deleted`);
      onClose();
      await refetchAfterChange();
    },
    onError: () => toast.error(`Couldn't delete the ${kind}. Try again.`),
  });

  const error = !preview.isError
    ? null
    : preview.error instanceof ApiError && preview.error.status === 404
      ? `This ${kind} no longer exists. Close this and refresh the page.`
      : `Couldn't check what deleting this ${kind} affects. Close this and try again.`;

  return (
    <ConfirmDeleteDialog
      open={!!record}
      onOpenChange={(open) => !open && onClose()}
      kind={kind}
      name={record?.name ?? ""}
      preview={preview.data}
      error={error}
      busy={remove.isPending}
      onConfirm={() => record && remove.mutate(record.id)}
    />
  );
}
