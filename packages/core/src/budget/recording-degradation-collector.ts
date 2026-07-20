import type { Degradation, DegradationCollector } from "../types.js";

/**
 * In-memory degradation collector for one conversion.
 */
export class RecordingDegradationCollector implements DegradationCollector {
  private readonly items: Degradation[];

  constructor() {
    this.items = [];
  }

  add(d: Degradation): void {
    this.items.push(d);
  }

  all(): ReadonlyArray<Degradation> {
    return this.items.slice();
  }
}
