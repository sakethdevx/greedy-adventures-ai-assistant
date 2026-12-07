/** Button label with the site's text-roll hover (the clone is drawn by CSS from data-label). */
export function Roll({ label }: { label: string }) {
  return (
    <span className="roll" data-label={label}>
      <span className="roll-text">{label}</span>
    </span>
  );
}
