import { useEffect, useState } from "react";
import { today } from "./dates";

/** The computer's local date, kept current across midnight. */
export function useToday(): string {
  const [value, setValue] = useState(() => today());
  useEffect(() => {
    const timer = window.setInterval(() => setValue(today()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return value;
}
