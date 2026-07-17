import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";

const base = Swal.mixin({
  buttonsStyling: false,
  customClass: {
    popup: "fleet-swal-popup",
    title: "fleet-swal-title",
    htmlContainer: "fleet-swal-html",
    confirmButton: "fleet-swal-confirm",
    cancelButton: "fleet-swal-cancel",
    denyButton: "fleet-swal-deny",
    actions: "fleet-swal-actions",
    icon: "fleet-swal-icon",
  },
});

export async function swalSuccess(title: string, text?: string) {
  return base.fire({
    icon: "success",
    title,
    text,
    timer: 2200,
    timerProgressBar: true,
    showConfirmButton: true,
    confirmButtonText: "OK",
  });
}

export async function swalError(title: string, text?: string) {
  return base.fire({
    icon: "error",
    title,
    text,
    confirmButtonText: "OK",
  });
}

export async function swalInfo(title: string, text?: string) {
  return base.fire({
    icon: "info",
    title,
    text,
    timer: 2600,
    timerProgressBar: true,
    confirmButtonText: "OK",
  });
}

export async function swalConfirm(opts: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}): Promise<boolean> {
  const result = await base.fire({
    icon: opts.danger ? "warning" : "question",
    title: opts.title,
    text: opts.text,
    showCancelButton: true,
    confirmButtonText: opts.confirmText ?? "Confirm",
    cancelButtonText: opts.cancelText ?? "Cancel",
    reverseButtons: true,
    focusCancel: true,
    customClass: {
      popup: "fleet-swal-popup",
      title: "fleet-swal-title",
      htmlContainer: "fleet-swal-html",
      confirmButton: opts.danger ? "fleet-swal-danger" : "fleet-swal-confirm",
      cancelButton: "fleet-swal-cancel",
      actions: "fleet-swal-actions",
      icon: "fleet-swal-icon",
    },
  });
  return result.isConfirmed;
}

export { Swal };
