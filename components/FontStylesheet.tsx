"use client";

import { useEffect, useRef, useState } from "react";

export function FontStylesheet({ href }: { href: string }) {
  const linkRef = useRef<HTMLLinkElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (linkRef.current?.sheet) {
      setLoaded(true);
    }
  }, []);

  return (
    <>
      <link
        ref={linkRef}
        rel="stylesheet"
        href={href}
        media={loaded ? "all" : "print"}
        onLoad={() => setLoaded(true)}
      />
      <noscript>
        <link rel="stylesheet" href={href} />
      </noscript>
    </>
  );
}
