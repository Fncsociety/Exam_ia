"use client";

import { useEffect, useState } from "react";

export default function Timer({ durationMinutes, onEnd }: { durationMinutes: number; onEnd?: () => void }) {
  const [seconds, setSeconds] = useState(durationMinutes * 60);

  useEffect(() => {
    if (seconds <= 0) {
      onEnd?.();
      return;
    }
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, onEnd]);

  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return <span className="font-mono font-bold">{minutes}:{remainder.toString().padStart(2, "0")}</span>;
}
