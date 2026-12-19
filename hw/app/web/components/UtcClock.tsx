"use client";
import { useEffect, useState } from "react";

// Starts from the server's UTC time and keeps ticking (screen recordings need a live clock).
export function UtcClock({ initial }: { initial: string }) {
  const [text, setText] = useState(format(initial));
  useEffect(() => {
    const offset = Date.parse(initial) - Date.now();
    const timer = setInterval(() => setText(format(new Date(Date.now() + offset).toISOString())), 1000);
    return () => clearInterval(timer);
  }, [initial]);
  return <time dateTime={initial} suppressHydrationWarning>{text}</time>;
}

function format(iso: string) {
  return iso.replace("T", " ").slice(0, 19) + " UTC";
}
