const SEGMENTS: Record<string, string[]> = {
  "0": ["a", "b", "c", "d", "e", "f"],
  "1": ["b", "c"],
  "2": ["a", "b", "g", "e", "d"],
  "3": ["a", "b", "g", "c", "d"],
  "4": ["f", "g", "b", "c"],
  "5": ["a", "f", "g", "c", "d"],
  "6": ["a", "f", "g", "e", "c", "d"],
  "7": ["a", "b", "c"],
  "8": ["a", "b", "c", "d", "e", "f", "g"],
  "9": ["a", "b", "c", "d", "f", "g"],
  "-": ["g"],
  " ": [],
};

export function SevenSegment({
  value,
  digits = 8,
  className = "",
  label,
}: {
  value: number;
  digits?: number;
  className?: string;
  label?: string;
}) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const text = safe.toString().padStart(digits, "0").slice(-digits);
  return (
    <div className={`seg-display ${className}`} role="img" aria-label={`${label ?? "score"} ${safe}`} data-testid="seven-segment">
      {text.split("").map((char, i) => {
        const on = SEGMENTS[char] ?? [];
        return (
          <div className="seg-digit" key={`${i}-${char}`}>
            {["a", "b", "c", "d", "e", "f", "g"].map((seg) => (
              <span key={seg} className={`seg seg-${seg}${on.includes(seg) ? " on" : ""}`} />
            ))}
          </div>
        );
      })}
    </div>
  );
}
