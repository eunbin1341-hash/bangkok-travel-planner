import { useCallback, useState, type ReactNode } from "react";
import { Snackbar, useSnackbarAdapter } from "seed-design/ui/snackbar";
import { BottomSheetBody, BottomSheetContent, BottomSheetFooter, BottomSheetRoot } from "seed-design/ui/bottom-sheet";
import {
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogRoot,
  AlertDialogTitle,
} from "seed-design/ui/alert-dialog";
import { ActionButton } from "seed-design/ui/action-button";

/** SEED Snackbar 로 짧은 피드백을 띄운다. */
export function useToast() {
  const adapter = useSnackbarAdapter();
  return useCallback(
    (message: string, variant: "default" | "positive" | "critical" = "default") =>
      adapter.create({ timeout: 2500, render: () => <Snackbar message={message} variant={variant} /> }),
    [adapter],
  );
}

/** SEED BottomSheet 래퍼: 스와이프/바깥 클릭/ESC 로 닫힘 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <BottomSheetRoot open={open} onOpenChange={(o) => !o && onClose()}>
      <BottomSheetContent
        title={title || undefined}
        aria-label={typeof title === "string" && title ? title : "상세"}
        description={description}
        showHandle
        maxHeight="88%"
      >
        <BottomSheetBody style={{ overflowY: "auto" }}>{children}</BottomSheetBody>
        {footer && <BottomSheetFooter>{footer}</BottomSheetFooter>}
      </BottomSheetContent>
    </BottomSheetRoot>
  );
}

/** 삭제 같은 되돌리기 어려운 동작 전 확인 */
export function useConfirm() {
  const [req, setReq] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    resolve: (ok: boolean) => void;
  } | null>(null);

  const confirm = useCallback(
    (title: string, description: string, confirmLabel = "삭제") =>
      new Promise<boolean>((resolve) => setReq({ title, description, confirmLabel, resolve })),
    [],
  );

  const close = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };

  const dialog = (
    <AlertDialogRoot open={!!req} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent layerIndex={60}>
        <AlertDialogHeader>
          <AlertDialogTitle>{req?.title}</AlertDialogTitle>
          <AlertDialogDescription>{req?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <ActionButton variant="neutralWeak" onClick={() => close(false)}>
            취소
          </ActionButton>
          <AlertDialogAction variant="criticalSolid" onClick={() => close(true)}>
            {req?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialogRoot>
  );

  return { confirm, dialog };
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
