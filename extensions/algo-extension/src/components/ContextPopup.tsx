import { createPortal } from "react-dom";
import type { RefObject } from "react";

export function ContextPopup({ popupRef, container }: { popupRef: RefObject<HTMLDivElement>; container?: HTMLElement }) {
  const dialog = (
    <div
      ref={popupRef}
      className="fixed rounded-lg border p-3 border-gray-300 bg-white shadow-xl text-center w-max"
      role="dialog"
    >
      <div>🚧🚧🚧🚧🚧🚧</div>
      WIP
      <div>🚧🚧🚧🚧🚧🚧</div>
    </div>
  );

  return container ? createPortal(dialog, container) : dialog;
}
