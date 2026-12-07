"use client";

import { useEffect, useRef } from "react";
import { CallbackForm } from "@/components/shared/callback-form";
import { CloseIcon } from "@/components/ui/icons";

/**
 * "Request a call back" dialog, like the real site's. Any element with data-contact="true"
 * opens it (nav menu, finale button, footer link, the floating button), so those stay server
 * components. Native <dialog> gives focus trapping, Escape and the backdrop for free.
 */
export function ContactDialog({ activities }: { activities: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const trigger = (e.target as Element | null)?.closest?.('[data-contact="true"]');
      if (!trigger) return;
      e.preventDefault();
      dialog.current?.showModal();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <dialog
      ref={dialog}
      className="contact-dlg"
      aria-labelledby="contactTitle"
      onClick={(e) => {
        // A click on the backdrop lands on the <dialog> element itself.
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <button
        type="button"
        className="cd-close"
        aria-label="Close"
        onClick={() => dialog.current?.close()}
      >
        <CloseIcon />
      </button>
      <h2 id="contactTitle">Request a call back</h2>
      <p className="cd-sub">
        Leave your number and we&apos;ll call you back to answer your questions.
      </p>
      <CallbackForm source="site" activities={activities} />
    </dialog>
  );
}
