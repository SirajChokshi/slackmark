import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from "react";
import type { BlockKitAction, BlockKitResolvers, BlockKitSurface } from "./types.js";

interface RenderContextValue {
  readonly onAction: ((action: BlockKitAction) => void) | undefined;
  readonly resolvers: BlockKitResolvers;
  readonly surface: BlockKitSurface;
}

const EMPTY_RESOLVERS: BlockKitResolvers = Object.freeze({});

const DEFAULT_CONTEXT: RenderContextValue = Object.freeze({
  onAction: undefined,
  resolvers: EMPTY_RESOLVERS,
  surface: "message",
});

const RenderContext = createContext<RenderContextValue>(DEFAULT_CONTEXT);

export interface BlockKitProviderProps {
  readonly children: ReactNode;
  readonly onAction?: ((action: BlockKitAction) => void) | undefined;
  readonly resolvers?: BlockKitResolvers | undefined;
  readonly surface?: BlockKitSurface | undefined;
}

export function BlockKitProvider({
  children,
  onAction = DEFAULT_CONTEXT.onAction,
  resolvers = DEFAULT_CONTEXT.resolvers,
  surface = DEFAULT_CONTEXT.surface,
}: BlockKitProviderProps): ReactElement {
  const value = useMemo<RenderContextValue>(
    () => ({ onAction, resolvers, surface }),
    [onAction, resolvers, surface],
  );

  return <RenderContext.Provider value={value}>{children}</RenderContext.Provider>;
}

export function useBlockKitContext(): RenderContextValue {
  return useContext(RenderContext);
}
