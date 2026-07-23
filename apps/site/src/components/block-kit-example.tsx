"use client";

import { useState, type ReactElement } from "react";
import {
  BlockKit,
  type BlockKitAction,
  type BlockKitInput,
  type BlockKitResolvers,
  type BlockKitTheme,
} from "react-blockkit";

/**
 * Inline live example for the react-blockkit docs: renders a payload with the
 * real <BlockKit /> component and tucks the source JSON behind a disclosure.
 * Demo directories stand in for a workspace API on the resolvers page —
 * functions cannot cross the server/client boundary, so the lookup tables
 * live here and are switched on with `withResolvers`.
 */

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

export interface BlockKitExampleProps {
  readonly data: BlockKitInput;
  readonly showActions?: boolean | undefined;
  readonly theme?: BlockKitTheme | undefined;
  readonly withResolvers?: boolean | undefined;
}

export function BlockKitExample({
  data,
  showActions = false,
  theme = "light",
  withResolvers = false,
}: BlockKitExampleProps): ReactElement {
  const [lastAction, setLastAction] = useState<BlockKitAction | undefined>(undefined);

  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-lg border border-soft">
      <div className={theme === "dark" ? "bg-[#1a1d21] p-4" : "bg-white p-4"}>
        <BlockKit
          data={data}
          onAction={showActions ? setLastAction : undefined}
          resolvers={withResolvers ? DEMO_RESOLVERS : undefined}
          theme={theme}
        />
      </div>
      {showActions ? (
        <div
          aria-live="polite"
          className="border-t border-soft bg-panel px-4 py-2 font-mono text-[12px] text-muted"
        >
          {lastAction === undefined
            ? "Interact with the message above — the BlockKitAction appears here."
            : JSON.stringify(lastAction)}
        </div>
      ) : null}
      <details className="border-t border-soft bg-panel">
        <summary className="cursor-pointer px-4 py-2 text-[12px] font-medium text-muted select-none hover:text-ink">
          View payload JSON
        </summary>
        <pre className="m-0 overflow-x-auto border-t border-soft px-4 py-3 font-mono text-[12px] leading-relaxed text-ink">
          {JSON.stringify(data, null, 2)}
        </pre>
      </details>
    </figure>
  );
}
