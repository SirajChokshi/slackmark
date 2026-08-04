import { deflate } from "pako/browser/deflate";

const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * Kroki and mermaid.ink both accept zlib-deflated, unpadded base64url payloads.
 */
export async function deflateBase64Url(value: string): Promise<string> {
  // CompressionStream specifies the decoded bytes, not a canonical encoded
  // representation. A pure-JS implementation keeps generated URLs byte-identical
  // across Node, Bun, Deno, Workers, and browsers.
  return encodeBase64Url(deflate(value));
}

function encodeBase64Url(bytes: Uint8Array): string {
  const output: string[] = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1];
    const third = bytes[index + 2];

    output.push(
      BASE64URL_ALPHABET[first >> 2] ?? "",
      BASE64URL_ALPHABET[((first & 0b11) << 4) | ((second ?? 0) >> 4)] ?? "",
    );
    if (second !== undefined) {
      output.push(BASE64URL_ALPHABET[((second & 0b1111) << 2) | ((third ?? 0) >> 6)] ?? "");
    }
    if (third !== undefined) {
      output.push(BASE64URL_ALPHABET[third & 0b11_1111] ?? "");
    }
  }
  return output.join("");
}
