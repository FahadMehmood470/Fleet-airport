"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteManagedUser } from "@/app/actions/users";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

export function DeleteUserButton({
  userId,
  userName,
  canDelete,
}: {
  userId: string;
  userName: string;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (!canDelete) return null;

  async function onDelete() {
    const ok = await swalConfirm({
      title: `Delete ${userName}?`,
      text: "This removes their login and profile permanently. This cannot be undone.",
      confirmText: "Delete user",
      danger: true,
    });
    if (!ok) return;

    startTransition(async () => {
      const res = await deleteManagedUser({ userId });
      if ("error" in res && res.error) {
        await swalError("Delete failed", res.error);
        return;
      }
      await swalSuccess("User deleted", `${userName} has been removed.`);
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={onDelete}
      disabled={pending}
      className="text-sm font-semibold text-red-600 hover:text-red-800 disabled:opacity-60"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
