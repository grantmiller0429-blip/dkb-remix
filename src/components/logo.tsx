export function DkbLogo({
  variant = "color",
  className = "h-8",
}: {
  variant?: "color" | "white";
  className?: string;
}) {
  const textColor = variant === "white" ? "#FFFFFF" : "#0A1D37";
  const accentColor = variant === "white" ? "#60B5FA" : "#148DEA";

  return (
    <svg
      viewBox="0 0 116 36"
      className={className}
      role="img"
      aria-label="DKB"
      fill="none"
    >
      <rect x="0" y="3" width="30" height="30" rx="8" fill={variant === "white" ? "#148DEA" : accentColor} />
      <path
        d="M8.5 11.5h6.2c3.9 0 6.5 2.4 6.5 6.5s-2.6 6.5-6.5 6.5H8.5V11.5zm3.4 2.8v7.4h2.5c2.2 0 3.4-1.3 3.4-3.7s-1.2-3.7-3.4-3.7h-2.5z"
        fill="#FFFFFF"
      />
      <text
        x="38"
        y="26"
        fontFamily="Inter, system-ui, sans-serif"
        fontSize="24"
        fontWeight="800"
        letterSpacing="-0.04em"
        fill={textColor}
        className={variant === "color" ? "dark:fill-white" : ""}
      >
        DKB
      </text>
    </svg>
  );
}

export function Wordmark({
  variant = "color",
  showTagline = false,
}: {
  variant?: "color" | "white";
  showTagline?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <DkbLogo variant={variant} className="h-8" />
      {showTagline ? (
        <span
          className={`hidden border-l pl-2.5 text-xs font-medium sm:inline-block ${
            variant === "white"
              ? "border-white/25 text-white/80"
              : "border-line text-muted dark:border-slate-700 dark:text-slate-400"
          }`}
        >
          Das kann Bank
        </span>
      ) : null}
    </span>
  );
}
