const BASE64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/**
 * Kroki and mermaid.ink both accept zlib-deflated, unpadded base64url payloads.
 */
export async function deflateBase64Url(value: string): Promise<string> {
  const stream = new CompressionStream("deflate");
  const compressed = readAll(stream.readable);
  const writer = stream.writable.getWriter();

  await writer.write(new TextEncoder().encode(value));
  await writer.close();
  writer.releaseLock();

  return encodeBase64Url(await compressed);
}

async function readAll(stream: GfmReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;

  while (true) {
    const result = await reader.read();
    if (result.done) {
      break;
    }
    if (result.value !== undefined) {
      chunks.push(result.value);
      length += result.value.byteLength;
    }
  }
  reader.releaseLock();

  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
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
