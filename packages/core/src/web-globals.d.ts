/**
 * Core intentionally compiles with `lib: ["es2023"]` so accidental DOM dependencies fail.
 * These declarations expose only the universal Web APIs used by the hosted renderers and
 * Slack uploader; Node, Bun, Deno, Workers, and browsers provide them at runtime.
 */

interface GfmReadableStreamReadResult<T> {
  readonly done: boolean;
  readonly value: T | undefined;
}

interface GfmReadableStreamDefaultReader<T> {
  read(): Promise<GfmReadableStreamReadResult<T>>;
  releaseLock(): void;
}

interface GfmReadableStream<T> {
  getReader(): GfmReadableStreamDefaultReader<T>;
}

interface GfmWritableStreamDefaultWriter<T> {
  write(chunk: T): Promise<void>;
  close(): Promise<void>;
  releaseLock(): void;
}

interface GfmWritableStream<T> {
  getWriter(): GfmWritableStreamDefaultWriter<T>;
}

interface GfmCompressionStream {
  readonly readable: GfmReadableStream<Uint8Array>;
  readonly writable: GfmWritableStream<Uint8Array>;
}

declare const CompressionStream: {
  new (format: "deflate"): GfmCompressionStream;
};

declare const DecompressionStream: {
  new (format: "deflate"): GfmCompressionStream;
};

declare class TextEncoder {
  encode(input?: string): Uint8Array;
}

declare class TextDecoder {
  decode(input?: Uint8Array): string;
}

interface URL {
  readonly origin: string;
  readonly password: string;
  readonly pathname: string;
  readonly protocol: string;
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
