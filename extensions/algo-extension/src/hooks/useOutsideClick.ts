import { useEffect, type RefObject } from "react";

/** Calls onOutside when a click lands outside every element in insideRefs. */
export function useOutsideClick(open: boolean, insideRefs: RefObject<HTMLElement>[], onOutside: () => void) {
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const path = e.composedPath();
      if (insideRefs.every((ref) => !path.includes(ref.current!))) onOutside();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [open]);
}
