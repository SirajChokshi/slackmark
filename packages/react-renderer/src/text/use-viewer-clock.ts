import { useEffect, useState } from "react";
import type { DateContext } from "./date.js";

const SERVER_CLOCK: DateContext = {};

/**
 * The reader's zone and clock for date formatting. The server (and the first
 * client render) read in UTC without a clock so markup is deterministic; the
 * client then re-labels in the viewer's zone, like the datetimepicker does.
 */
export function useViewerClock(): DateContext {
  const [clock, setClock] = useState<DateContext>(SERVER_CLOCK);
  useEffect(() => {
    setClock({
      now: Math.floor(Date.now() / 1000),
      timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  }, []);
  return clock;
}
