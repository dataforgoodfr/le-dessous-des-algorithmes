import { useRef, useState } from "react";
import { SunflowerIcon } from "./SunflowerIcon";
import { ContextPopup } from "./ContextPopup";
import { usePopupAnchor } from "../hooks/usePopupAnchor";
import { useOutsideClick } from "../hooks/useOutsideClick";

export function ContextBadge({ popupContainer }: { popupContainer?: HTMLElement }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  usePopupAnchor(open, buttonRef, popupRef);
  useOutsideClick(open, [rootRef, popupRef], () => setOpen(false));

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="group relative flex justify-center items-center p-0 cursor-pointer bg-transparent border-0"
        aria-label="Le dessous des algorithmes"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen((v) => !v);
        }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 -translate-x-1/2 h-[155%] aspect-square rounded-full bg-gray-200 opacity-0 group-hover:opacity-100"
        />
        <SunflowerIcon className="relative size-6" />
      </button>
      {open && <ContextPopup popupRef={popupRef} container={popupContainer} />}
    </div>
  );
}
