export function DkbLogo({ className = "h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 40" className={className} aria-hidden="true">
      <text x="0" y="28" fontFamily="system-ui, sans-serif" fontSize="28" fontWeight="700" fill="#003366">DKB</text>
      <text x="0" y="38" fontFamily="system-ui, sans-serif" fontSize="8" fill="#0066CC">Das kann Bank</text>
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-3">
      <DkbLogo className="h-9" />
    </span>
  );
}
