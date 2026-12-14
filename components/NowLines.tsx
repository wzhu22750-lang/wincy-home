"use client";

import { useEffect, useState } from "react";

let hasLoadedHomeOnce = false;

export function NowLines({ lines }: { lines: string[] }) {
  const [isReturn] = useState(() => hasLoadedHomeOnce);

  useEffect(() => {
    hasLoadedHomeOnce = true;
  }, []);

  return (
    <div className="now-list">
      {lines.map((line, idx) => (
        <p
          key={idx}
          className={isReturn ? "ink-bleed" : "ink-brush-wipe"}
          style={{
            animationDelay: isReturn
              ? `${140 + idx * 260}ms`
              : `${240 + idx * 720}ms`,
          }}
        >
          {line}
        </p>
      ))}
    </div>
  );
}
