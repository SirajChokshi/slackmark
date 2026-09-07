import { useEffect, useState, type ReactNode } from "react";
import { useBlockKitContext } from "../context.js";
import { formatSlackDate, type DateContext } from "./date.js";

interface ViewerDateProps {
  readonly fallback?: string | undefined;
  readonly format: string;
  readonly timestamp: number;
}

export function ViewerDate({ fallback, format, timestamp }: ViewerDateProps): ReactNode {
  const { resolvers } = useBlockKitContext();
  const [clock, setClock] = useState<DateContext>({});
  useEffect(() => {
    setClock({
      now: Math.floor(Date.now() / 1000),
      timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }, []);
  return resolvers.date?.(timestamp, format) ?? formatSlackDate(timestamp, format, fallback, clock);
}
