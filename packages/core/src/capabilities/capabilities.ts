/**
 * Capability profiles keyed to Slack changelog dates.
 * @see design/mapping-matrix.md
 */
import { ConfigurationError } from "../errors.js";

export interface CapabilityFlags {
  readonly markdownBlock: boolean;
  readonly tableBlock: boolean;
  readonly preformattedLanguage: boolean;
  readonly headerLevel: boolean;
  readonly dataTable: boolean;
  readonly dataVisualization: boolean;
  readonly containerBlock: boolean;
}

export type CapabilityFlag = keyof CapabilityFlags;
const CAPABILITY_KEYS: ReadonlyArray<CapabilityFlag> = [
  "markdownBlock",
  "tableBlock",
  "preformattedLanguage",
  "headerLevel",
  "dataTable",
  "dataVisualization",
  "containerBlock",
];

export const CapabilityPresetName = {
  Latest: "latest",
  Conservative: "conservative",
  D2025_02: "2025-02",
  D2025_08: "2025-08",
  D2026_03: "2026-03",
  D2026_05: "2026-05",
  D2026_06: "2026-06",
} as const;

export type CapabilityPresetName = (typeof CapabilityPresetName)[keyof typeof CapabilityPresetName];

const ALL_OFF: CapabilityFlags = {
  markdownBlock: false,
  tableBlock: false,
  preformattedLanguage: false,
  headerLevel: false,
  dataTable: false,
  dataVisualization: false,
  containerBlock: false,
};

/** Baseline rich_text path only — every optional Slack capability off. */
const CONSERVATIVE: CapabilityFlags = { ...ALL_OFF };

const P_2025_02: CapabilityFlags = {
  ...CONSERVATIVE,
  markdownBlock: true,
};

const P_2025_08: CapabilityFlags = {
  ...P_2025_02,
  tableBlock: true,
};

const P_2026_03: CapabilityFlags = {
  ...P_2025_08,
  preformattedLanguage: true,
  headerLevel: true,
};

const P_2026_05: CapabilityFlags = {
  ...P_2026_03,
  dataTable: true,
};

const P_2026_06: CapabilityFlags = {
  ...P_2026_05,
  dataVisualization: true,
  containerBlock: true,
};

const LATEST: CapabilityFlags = { ...P_2026_06 };

export const CAPABILITY_PRESETS: {
  readonly latest: CapabilityFlags;
  readonly conservative: CapabilityFlags;
  readonly "2025-02": CapabilityFlags;
  readonly "2025-08": CapabilityFlags;
  readonly "2026-03": CapabilityFlags;
  readonly "2026-05": CapabilityFlags;
  readonly "2026-06": CapabilityFlags;
} = {
  latest: LATEST,
  conservative: CONSERVATIVE,
  "2025-02": P_2025_02,
  "2025-08": P_2025_08,
  "2026-03": P_2026_03,
  "2026-05": P_2026_05,
  "2026-06": P_2026_06,
};

export type CapabilityFlagsPartial = {
  readonly [K in CapabilityFlag]?: boolean;
};

/**
 * Resolve a preset name, flags object, or preset + overrides into immutable flags.
 * Unknown preset names throw {@link ConfigurationError}: silently substituting
 * `latest` would enable every capability behind a typo.
 */
export function resolveCapabilities(
  input: CapabilityPresetName | CapabilityFlags | CapabilityFlagsPartial | undefined,
  overrides?: CapabilityFlagsPartial,
): CapabilityFlags {
  let base: CapabilityFlags;
  if (input === undefined) {
    base = CAPABILITY_PRESETS.latest;
  } else if (typeof input === "string") {
    const preset = isPresetName(input) ? CAPABILITY_PRESETS[input] : undefined;
    if (preset === undefined) {
      throw new ConfigurationError(
        `Unknown capability preset; use one of: ${Object.keys(CAPABILITY_PRESETS).join(", ")}.`,
      );
    }
    base = preset;
  } else {
    const normalized = normalizeFlags(input, "capabilities");
    base = isFullFlags(normalized) ? normalized : { ...CAPABILITY_PRESETS.latest, ...normalized };
  }
  if (overrides === undefined) {
    return Object.freeze({ ...base });
  }
  return Object.freeze({
    ...base,
    ...normalizeFlags(overrides, "capabilityOverrides"),
  });
}

function normalizeFlags(value: unknown, label: string): CapabilityFlagsPartial {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigurationError(`${label} must be a plain object`, {
      code: "invalid_capabilities",
      stage: "configuration",
    });
  }
  let prototype: object | null;
  let keys: ReadonlyArray<string>;
  try {
    prototype = Object.getPrototypeOf(value);
    keys = Object.keys(value);
  } catch (cause) {
    throw new ConfigurationError(`${label} could not be inspected`, {
      code: "invalid_capabilities",
      stage: "configuration",
      cause,
    });
  }
  if (prototype !== Object.prototype && prototype !== null) {
    throw new ConfigurationError(`${label} must be a plain object`, {
      code: "invalid_capabilities",
      stage: "configuration",
    });
  }
  const normalized: Partial<Record<CapabilityFlag, boolean>> = {};
  for (const key of keys) {
    if (!isCapabilityKey(key)) {
      throw new ConfigurationError(`Unknown ${label} key: ${key}`, {
        code: "invalid_capabilities",
        stage: "configuration",
      });
    }
    let flag: unknown;
    try {
      flag = Reflect.get(value, key);
    } catch (cause) {
      throw new ConfigurationError(`${label}.${key} could not be read`, {
        code: "invalid_capabilities",
        stage: "configuration",
        cause,
      });
    }
    if (typeof flag !== "boolean") {
      throw new ConfigurationError(`${label}.${key} must be boolean`, {
        code: "invalid_capabilities",
        stage: "configuration",
      });
    }
    normalized[key] = flag;
  }
  return normalized;
}

function isCapabilityKey(value: string): value is CapabilityFlag {
  return CAPABILITY_KEYS.includes(value as CapabilityFlag);
}

// TS narrows string inputs to CapabilityPresetName, but JS callers can pass
// any string; membership must be checked at runtime.
function isPresetName(value: string): value is CapabilityPresetName {
  return Object.hasOwn(CAPABILITY_PRESETS, value);
}

function isFullFlags(value: CapabilityFlags | CapabilityFlagsPartial): value is CapabilityFlags {
  return (
    typeof value.markdownBlock === "boolean" &&
    typeof value.tableBlock === "boolean" &&
    typeof value.preformattedLanguage === "boolean" &&
    typeof value.headerLevel === "boolean" &&
    typeof value.dataTable === "boolean" &&
    typeof value.dataVisualization === "boolean" &&
    typeof value.containerBlock === "boolean"
  );
}
