"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MenuIcon } from "@/components/ui/icons";

export interface NavMenuLink {
  label: string;
  href: string;
  external?: boolean;
}

/**
 * The three-bar menu shown below 960px. Closes on outside click, Escape and on choosing a link.
 * The "Contact us" row carries data-contact so the contact dialog opens it.
 */
export function NavMenu({ links }: { links: NavMenuLink[] }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="acct nav-menu" ref={root}>
      <button
        type="button"
        className="acct-btn nav-menu-btn"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Menu"
        onClick={() => setOpen((v) => !v)}
      >
        <MenuIcon />
      </button>
      <div className="acct-menu" id={menuId} hidden={!open} onClick={() => setOpen(false)}>
        {links.map((l) => (
          <a
            key={l.label}
            href={l.href}
            {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            {l.label}
          </a>
        ))}
        <button type="button" data-contact="true" aria-haspopup="dialog">
          Contact us
        </button>
      </div>
    </div>
  );
}
