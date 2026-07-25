"use client";

import { useState, type ReactElement } from "react";
import {
  BlockKit,
  type BlockKitAction,
  type BlockKitInput,
  type BlockKitResolvers,
  type BlockKitSurface,
  type BlockKitTheme,
} from "react-blockkit";

/** Docs live example — demo resolvers live here because functions cannot cross the RSC boundary. */

const DEMO_USERS: Readonly<Record<string, string>> = {
  U024BE7LH: "Maya Ito",
  U0G9QF9C6: "Sam Reyes",
};

const DEMO_CHANNELS: Readonly<Record<string, string>> = {
  C024BE91L: "release-train",
  C0G9QF9GZ: "design-crit",
};

const DEMO_USERGROUPS: Readonly<Record<string, string>> = {
  S0614TZR7: "on-call",
};

const DEMO_RESOLVERS: BlockKitResolvers = {
  channel: (id) => DEMO_CHANNELS[id],
  user: (id) => DEMO_USERS[id],
  usergroup: (id) => DEMO_USERGROUPS[id],
};

function payloadJson(data: BlockKitInput): string {
  const value: unknown = typeof data === "string" ? JSON.parse(data) : data;
  return JSON.stringify(value, null, 2);
}

export interface BlockKitExampleProps {
  readonly data: BlockKitInput;
  readonly showActions?: boolean | undefined;
  readonly surface?: BlockKitSurface | undefined;
  readonly theme?: BlockKitTheme | undefined;
  readonly withResolvers?: boolean | undefined;
  /** Short label above the render, for figures that pair two variants. */
  readonly label?: string | undefined;
}

export function BlockKitExample({
  data,
  showActions = false,
  surface = "message",
  theme = "light",
  withResolvers = false,
  label,
}: BlockKitExampleProps): ReactElement {
  const [lastAction, setLastAction] = useState<BlockKitAction | undefined>(undefined);

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      {label === undefined ? null : (
        <div className="border-b border-soft bg-panel px-4 py-2 text-xs font-semibold text-muted">
          {label}
        </div>
      )}
      <div
        className={
          theme === "dark" ? "overflow-x-auto bg-[#1a1d21] p-4" : "overflow-x-auto bg-white p-4"
        }
      >
        <BlockKit
          data={data}
          onAction={showActions ? setLastAction : undefined}
          resolvers={withResolvers ? DEMO_RESOLVERS : undefined}
          surface={surface}
          theme={theme}
        />
      </div>
      {showActions ? (
        <div
          aria-live="polite"
          className="border-t border-soft bg-panel px-4 py-2 font-mono text-xs text-muted"
        >
          {lastAction === undefined
            ? "Interact with the message above. The BlockKitAction appears here."
            : JSON.stringify(lastAction)}
        </div>
      ) : null}
      <details className="border-t border-soft bg-panel">
        <summary className="cursor-pointer px-4 py-2 text-xs font-medium text-muted select-none hover:text-ink">
          View payload JSON
        </summary>
        <pre className="m-0 overflow-x-auto border-t border-soft px-4 py-3 font-mono text-xs leading-relaxed text-ink">
          {payloadJson(data)}
        </pre>
      </details>
    </figure>
  );
}
