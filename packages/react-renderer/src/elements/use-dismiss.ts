import { useEffect, type RefObject } from "react";

/**
 * Closes a popover on any pointer press outside the host element. Document
 * listeners are external synchronization, so this is effect work by design;
 * the listener exists only while the popover is open.
 */
export function useDismissOnOutsidePress(
  open: boolean,
  hostRef: RefObject<HTMLElement | null>,
  close: () => void,
): void {
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: PointerEvent): void => {
      const host = hostRef.current;
      if (host !== null && event.target instanceof Node && !host.contains(event.target)) {
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [close, hostRef, open]);
}
