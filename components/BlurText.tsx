"use client";

export function BlurText({
  text,
  className,
  delayStart = 120,
  stepMs = 36,
  slow = false,
}: {
  text: string;
  className?: string;
  delayStart?: number;
  stepMs?: number;
  slow?: boolean;
}) {
  const chars = Array.from(text);
  return (
    <p className={className} aria-label={text}>
      {chars.map((ch, idx) => (
        <span
          key={idx}
          className={slow ? "blur-glyph blur-glyph-slow" : "blur-glyph"}
          aria-hidden="true"
          style={{ animationDelay: `${delayStart + idx * stepMs}ms` }}
        >
          {ch === " " ? "\u00A0" : ch}
        </span>
      ))}
    </p>
  );
}
