/**
 * Core intentionally compiles with `lib: ["es2023"]` so accidental DOM dependencies fail.
 * These declarations expose only the universal Web APIs used by the hosted renderers and
 * Slack uploader; Node, Bun, Deno, Workers, and browsers provide them at runtime.
 */

interface URL {
  readonly origin: string;
  readonly password: string;
  readonly pathname: string;
  readonly protocol: string;
  // Test tsconfig includes src, and this constructor shadows Node's URL.
  readonly searchParams: URLSearchParams;
  readonly username: string;
}

interface URLSearchParams {
  get(name: string): string | null;
}

declare const URL: {
  new (input: string): URL;
};

interface Response {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

interface AbortSignal {
  readonly aborted: boolean;
  readonly reason: unknown;
  addEventListener(
    type: "abort",
    listener: () => void,
    options?: { readonly once?: boolean },
  ): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

declare class AbortController {
  readonly signal: AbortSignal;
  abort(reason?: unknown): void;
}

declare function fetch(
  input: string,
  init: {
    readonly method: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly body: string | Uint8Array;
    readonly signal?: AbortSignal;
  },
): Promise<Response>;

declare function setTimeout(handler: () => void, timeout: number): unknown;
declare function clearTimeout(timeout: unknown): void;
