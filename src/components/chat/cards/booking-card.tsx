"use client";

import { useId, useMemo, useState } from "react";
import "@/components/shared/callback-form.css";
import { Flag } from "@/components/ui/flag";
import type { ChatTools } from "@/lib/ai/tools";
import {
  BookingRequestSchema,
  bookableWindow,
  bookingTotal,
  MAX_PARTICIPANTS,
  type BookingConfirmation,
} from "@/lib/booking";
import type { BookingOption, OpenBookingOutput } from "@/lib/card-types";
import { eligibilityHeadline, evaluateEligibility, type JumperInput } from "@/lib/eligibility";
import { formatPublished } from "@/lib/money";
import { useChatActions } from "../chat-context";
import type { ToolCardProps } from "../tool-card-registry";
import "./cards.css";

type Part = Extract<ToolCardProps["part"], { type: "tool-openBookingCard" }>;
type Ready = Extract<OpenBookingOutput, { status: "ready" }>;

interface JumperDraft {
  name: string;
  age: string;
  weightKg: string;
  medicalDeclared: boolean;
  notes: string;
}

const blankJumper = (): JumperDraft => ({
  name: "",
  age: "",
  weightKg: "",
  medicalDeclared: false,
  notes: "",
});

const toNumber = (v: string): number => (v.trim() === "" ? Number.NaN : Number(v));

/** Renders the output of openBookingCard: the booking form. It creates nothing by itself. */
export function BookingCard({ part }: { part: Part }) {
  switch (part.state) {
    case "input-streaming":
    case "input-available":
      return (
        <div className="cc-note" role="status">
          Opening the booking form
        </div>
      );
    case "output-error":
      return <div className="cc-note">Could not open the booking form. Please try again.</div>;
    case "output-available": {
      const out = part.output as ChatTools["openBookingCard"]["output"];
      if (out.status !== "ready") {
        return <div className="cc-note">Choose a package first, then I can open the form.</div>;
      }
      return <BookingForm out={out} />;
    }
    default:
      return null;
  }
}

function BookingForm({ out }: { out: Ready }) {
  const uid = useId();
  const { send, busy } = useChatActions();
  const window_ = useMemo(() => bookableWindow(new Date()), []);

  const [selectedId, setSelectedId] = useState<string | null>(out.selectedId);
  const [travelDate, setTravelDate] = useState(out.prefill.travelDate ?? "");
  const [participants, setParticipants] = useState(out.prefill.participants);
  const [lead, setLead] = useState({ name: "", email: "", phone: "" });
  const [jumpers, setJumpers] = useState<JumperDraft[]>(() =>
    Array.from({ length: MAX_PARTICIPANTS }, blankJumper),
  );
  const [acknowledged, setAcknowledged] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<BookingConfirmation | null>(null);
  // One key per card: a double click or a retry after a lost response is the same booking.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const selected: BookingOption | undefined = out.options.find((o) => o.id === selectedId);
  const active = jumpers.slice(0, participants);

  // Live advisory check: the same function the server runs. Only jumpers with numbers count.
  const measured: JumperInput[] = active
    .map((j) => ({
      name: j.name,
      age: toNumber(j.age),
      weightKg: toNumber(j.weightKg),
      medicalDeclared: j.medicalDeclared,
      notes: j.notes,
    }))
    .filter((j) => Number.isFinite(j.age) && Number.isFinite(j.weightKg));
  const eligibility =
    selected && measured.length > 0 ? evaluateEligibility(selected.policy, measured) : null;

  const request = {
    packageId: selectedId ?? "",
    travelDate,
    participants,
    lead,
    jumpers: active.map((j) => ({
      name: j.name,
      age: toNumber(j.age),
      weightKg: toNumber(j.weightKg),
      medicalDeclared: j.medicalDeclared,
      ...(j.notes.trim() ? { notes: j.notes.trim() } : {}),
    })),
    acknowledgedReview: acknowledged,
    idempotencyKey,
  };
  const validation = BookingRequestSchema.safeParse(request);
  const errors: Record<string, string> = {};
  if (attempted && !validation.success) {
    for (const issue of validation.error.issues) errors[issue.path.join(".")] ??= issue.message;
  }
  if (attempted && !selectedId) errors.packageId = "Choose a package";

  const blocked = eligibility?.status === "ineligible";
  const needsAck = eligibility?.status === "needs_review";
  const total = selected ? bookingTotal(selected.priceAmount, participants) : null;

  function setJumper(i: number, patch: Partial<JumperDraft>) {
    setJumpers((prev) => prev.map((j, k) => (k === i ? { ...j, ...patch } : j)));
  }

  async function confirm() {
    setAttempted(true);
    setServerError(null);
    if (!selectedId || !validation.success || blocked) return;
    if (needsAck && !acknowledged) return;

    setSending(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });
      const body: unknown = await res.json().catch(() => null);
      if (res.ok) {
        setResult(body as BookingConfirmation);
        return;
      }
      const code = (body as { error?: string } | null)?.error;
      setServerError(
        res.status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : code === "ineligible"
            ? "A published limit is exceeded, so this request cannot be sent. You can ask for a call back instead."
            : code === "needs_acknowledgement"
              ? "Please tick the box to confirm you understand the operator will review this request."
              : code === "package_unavailable"
                ? "That package is no longer available."
                : "We could not send your request. Nothing was booked. Please try again.",
      );
    } catch {
      setServerError("We could not send your request. Nothing was booked. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (result) return <Ticket result={result} option={selected} out={out} />;

  const id = (name: string) => `${uid}-${name}`;
  const err = (key: string) =>
    errors[key] ? (
      <p className="cb-err" id={`${id(key)}-err`}>
        {errors[key]}
      </p>
    ) : null;
  const inv = (key: string) =>
    errors[key] ? ({ "aria-invalid": true, "aria-describedby": `${id(key)}-err` } as const) : {};

  return (
    <form
      className="cc-card bk"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void confirm();
      }}
    >
      <header className="bk-head">
        <h3>Booking request</h3>
        <p>
          {out.experienceTitle}
          <span> · nothing is booked until you press Confirm Booking</span>
        </p>
      </header>

      {out.prefillNotes.length > 0 && (
        <p className="bk-fine" role="note">
          {out.prefillNotes.join(" ")}
        </p>
      )}

      <fieldset className="bk-group">
        <legend>Package</legend>
        <div className="bk-opts">
          {out.options.map((o) => (
            <label key={o.id} className={`bk-opt${o.id === selectedId ? " bk-opt-on" : ""}`}>
              <input
                type="radio"
                name={id("pkg")}
                value={o.id}
                checked={o.id === selectedId}
                onChange={() => setSelectedId(o.id)}
              />
              <span className="bk-opt-main">
                <strong>{o.name}</strong>
                <small>{o.inclusions.slice(0, 3).join(", ")}</small>
              </span>
              <span className="bk-opt-price">
                {o.priceText}
                {o.priceUnit && <small>{o.priceUnit}</small>}
              </span>
            </label>
          ))}
        </div>
        {err("packageId")}
      </fieldset>

      <div className="bk-two">
        <div className="cb-row">
          <label htmlFor={id("date")}>Travel date</label>
          <input
            id={id("date")}
            type="date"
            min={window_.min}
            max={window_.max}
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            {...inv("travelDate")}
          />
          {err("travelDate")}
        </div>
        <div className="cb-row">
          <label id={id("pp")}>Jumpers</label>
          <div className="bk-step" role="group" aria-labelledby={id("pp")}>
            <button
              type="button"
              className="round-btn"
              aria-label="Fewer jumpers"
              disabled={participants <= 1}
              onClick={() => setParticipants((n) => Math.max(1, n - 1))}
            >
              −
            </button>
            <output aria-live="polite">{participants}</output>
            <button
              type="button"
              className="round-btn"
              aria-label="More jumpers"
              disabled={participants >= MAX_PARTICIPANTS}
              onClick={() => setParticipants((n) => Math.min(MAX_PARTICIPANTS, n + 1))}
            >
              +
            </button>
          </div>
        </div>
      </div>

      <fieldset className="bk-group">
        <legend>Your details</legend>
        <div className="cb-row">
          <label htmlFor={id("lname")}>Name</label>
          <input
            id={id("lname")}
            autoComplete="name"
            value={lead.name}
            onChange={(e) => setLead({ ...lead, name: e.target.value })}
            {...inv("lead.name")}
          />
          {err("lead.name")}
        </div>
        <div className="cb-row">
          <label htmlFor={id("lemail")}>Email</label>
          <input
            id={id("lemail")}
            type="email"
            autoComplete="email"
            value={lead.email}
            onChange={(e) => setLead({ ...lead, email: e.target.value })}
            {...inv("lead.email")}
          />
          {err("lead.email")}
        </div>
        <div className="cb-row">
          <label htmlFor={id("lphone")}>Phone</label>
          <input
            id={id("lphone")}
            type="tel"
            autoComplete="tel"
            placeholder="+66 81 234 5678"
            value={lead.phone}
            onChange={(e) => setLead({ ...lead, phone: e.target.value })}
            {...inv("lead.phone")}
          />
          {err("lead.phone")}
        </div>
      </fieldset>

      {active.map((j, i) => (
        <fieldset className="bk-group" key={i}>
          <legend>{participants === 1 ? "Jumper" : `Jumper ${i + 1}`}</legend>
          <div className="cb-row">
            <label htmlFor={id(`jn${i}`)}>Name</label>
            <input
              id={id(`jn${i}`)}
              value={j.name}
              onChange={(e) => setJumper(i, { name: e.target.value })}
              {...inv(`jumpers.${i}.name`)}
            />
            {err(`jumpers.${i}.name`)}
          </div>
          <div className="bk-two">
            <div className="cb-row">
              <label htmlFor={id(`ja${i}`)}>Age</label>
              <input
                id={id(`ja${i}`)}
                inputMode="numeric"
                value={j.age}
                onChange={(e) => setJumper(i, { age: e.target.value.replace(/\D/g, "") })}
                {...inv(`jumpers.${i}.age`)}
              />
              {err(`jumpers.${i}.age`)}
            </div>
            <div className="cb-row">
              <label htmlFor={id(`jw${i}`)}>Weight (kg)</label>
              <input
                id={id(`jw${i}`)}
                inputMode="numeric"
                value={j.weightKg}
                onChange={(e) => setJumper(i, { weightKg: e.target.value.replace(/\D/g, "") })}
                {...inv(`jumpers.${i}.weightKg`)}
              />
              {err(`jumpers.${i}.weightKg`)}
            </div>
          </div>
          <label className="bk-check">
            <input
              type="checkbox"
              checked={j.medicalDeclared}
              onChange={(e) => setJumper(i, { medicalDeclared: e.target.checked })}
            />
            <span>I will declare any medical condition or medication to the operator.</span>
          </label>
          <div className="cb-row">
            <label htmlFor={id(`jt${i}`)}>
              Note for the operator <span>(optional)</span>
            </label>
            <input
              id={id(`jt${i}`)}
              maxLength={500}
              value={j.notes}
              onChange={(e) => setJumper(i, { notes: e.target.value })}
            />
          </div>
        </fieldset>
      ))}

      {selected && (
        <section className="bk-policy" aria-label="Published requirements">
          <h4>Published requirements</h4>
          <ul>
            <li>Weight: {selected.weightText ?? "not published for this package"}</li>
            <li>Age: {selected.ageText ?? "not published for this package"}</li>
            <li>
              Insurance:{" "}
              {selected.insurance === "included"
                ? "included"
                : selected.insurance === "not_provided"
                  ? "not provided"
                  : "not published"}
            </li>
          </ul>
          {out.termsNote && <p className="bk-fine">{out.termsNote}</p>}
        </section>
      )}

      {eligibility && (
        <div className={`bk-advice bk-advice-${eligibility.status}`} role="status">
          <strong>{eligibilityHeadline(eligibility.status)}</strong>
          {eligibility.reasons.length > 0 && (
            <ul>
              {eligibility.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          <p className="bk-fine">Advisory only. The operator decides on the day.</p>
        </div>
      )}

      {needsAck && (
        <label className="bk-check">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => setAcknowledged(e.target.checked)}
          />
          <span>I understand the operator will review this and may change or decline it.</span>
        </label>
      )}

      {selected && total != null && (
        <div className="bk-total">
          <span>
            {selected.priceText} × {participants}
          </span>
          <strong>{formatPublished(total, selected.currency)}</strong>
        </div>
      )}
      <p className="bk-fine">
        {out.paymentNote ?? "Nothing is charged on the website. You pay as shown on your booking."}{" "}
        This is a request until the operator confirms.
      </p>

      {serverError && (
        <p className="cb-err" role="alert">
          {serverError}
        </p>
      )}
      {attempted && !validation.success && !blocked && (
        <p className="cb-err" role="alert">
          Please fix the highlighted fields.
        </p>
      )}

      <button
        type="submit"
        className="btn btn-dark bk-confirm"
        disabled={sending || blocked || (needsAck && !acknowledged)}
      >
        {sending ? "Sending" : "Confirm Booking"}
      </button>

      {blocked && (
        <button
          type="button"
          className="btn btn-light bk-confirm"
          disabled={busy}
          onClick={() => send("I'd like someone to call me back about the limits for my group.")}
        >
          Ask for a call back
        </button>
      )}
    </form>
  );
}

function Ticket({
  result,
  option,
  out,
}: {
  result: BookingConfirmation;
  option: BookingOption | undefined;
  out: Ready;
}) {
  return (
    <article className="cc-card bk bk-ticket" role="status">
      <p className="bk-ticket-label">Booking request received</p>
      <p className="bk-ref">{result.ref}</p>
      {option && (
        <p className="cc-loc">
          <Flag countryCode={option.countryCode} shape="4x3" size={18} className="cc-flag" />
          {option.destination}
        </p>
      )}
      <dl className="bk-dl">
        <dt>Package</dt>
        <dd>
          {result.experienceTitle}, {result.packageName}
        </dd>
        <dt>Date</dt>
        <dd>{result.travelDate}</dd>
        <dt>Jumpers</dt>
        <dd>{result.participants}</dd>
        <dt>Total</dt>
        <dd>{formatPublished(result.priceTotal, result.currency)}</dd>
      </dl>
      <p className="bk-fine">
        {result.duplicate ? "This request was already received. " : ""}
        {out.paymentNote ?? "Nothing is charged on the website."} The operator confirms your
        request.
        {out.confirmNote ? ` ${out.confirmNote}.` : ""}
      </p>
    </article>
  );
}
