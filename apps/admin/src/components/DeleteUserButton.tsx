"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteManagedUser } from "@/app/actions/users";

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

  function onDelete() {
    if (
      !window.confirm(
        `Delete ${userName}? This removes their login and profile permanently.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const res = await deleteManagedUser({ userId });
      if ("error" in res && res.error) {
        window.alert(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={onDelete}
      disabled={pending}
      className="text-sm font-medium text-red-600 hover:text-red-800 disabled:opacity-60"
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
