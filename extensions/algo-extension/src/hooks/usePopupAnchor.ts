import { useLayoutEffect, useState, type RefObject } from "react";

type Anchor = { top: number; left: number };

/** Keeps the popup's top-right aligned with the button's top-right, in viewport coordinates. */
export function usePopupAnchor(open: boolean, buttonRef: RefObject<HTMLElement>, popupRef: RefObject<HTMLElement>) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  useLayoutEffect(() => {
    const el = popupRef.current;
    if (!open || !anchor || !el) return;
    // fixed is relative to the nearest transformed/contained ancestor, not the viewport, so measure where it really lands and correct it.
    el.style.top = `${anchor.top}px`;
    el.style.left = `${anchor.left - el.offsetWidth}px`;
    const r = el.getBoundingClientRect();
    el.style.top = `${anchor.top + (anchor.top - r.top)}px`;
    el.style.left = `${anchor.left - el.offsetWidth + (anchor.left - r.right)}px`;
  }, [open, anchor, popupRef]);

  useLayoutEffect(() => {
    if (!open) return;
    const updateAnchor = () => {
      const rect = buttonRef.current!.getBoundingClientRect();
      setAnchor({ top: rect.top, left: rect.right });
    };
    updateAnchor();
    window.addEventListener("scroll", updateAnchor, true);
    window.addEventListener("resize", updateAnchor);
    return () => {
      window.removeEventListener("scroll", updateAnchor, true);
      window.removeEventListener("resize", updateAnchor);
    };
  }, [open, buttonRef]);
}
