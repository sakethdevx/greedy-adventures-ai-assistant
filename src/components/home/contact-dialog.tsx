"use client";

import { useEffect, useRef, useState } from "react";
import { CallbackForm } from "@/components/shared/callback-form";
import { CloseIcon } from "@/components/ui/icons";

/**
 * "Request a call back" dialog, like the real site's. Any element with data-contact="true"
 * opens it (nav menu, finale button, footer link, the floating button), so those stay server
 * components. Native <dialog> gives focus trapping, Escape and the backdrop for free.
 */
export function ContactDialog({ activities }: { activities: string[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Bumped on every close so a finished or half-filled form never greets the next visitor.
  const [session, setSession] = useState(0);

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
      onClose={() => setSession((n) => n + 1)}
      onClick={(e) => {
        // Close only when the click is outside the dialog box (the backdrop), not on its padding.
        const el = dialog.current;
        if (!el || e.target !== el) return;
        const r = el.getBoundingClientRect();
        const inside =
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom;
        if (!inside) el.close();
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
      <CallbackForm key={session} source="site" activities={activities} />
    </dialog>
  );
}
