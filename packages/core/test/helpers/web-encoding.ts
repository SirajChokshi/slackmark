export async function inflateBase64Url(encoded: string): Promise<string> {
  const stream = new DecompressionStream("deflate");
  const output = readAll(stream.readable);
  const writer = stream.writable.getWriter();
  await writer.write(decodeBase64Url(encoded));
  await writer.close();
  writer.releaseLock();
  return new TextDecoder().decode(await output);
}

export function noisySource(length = 12_000): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const characters: string[] = [];
  let state = 0x1234_abcd;
  for (let index = 0; index < length; index += 1) {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    characters.push(alphabet[state % alphabet.length] ?? "A");
  }
  return characters.join("");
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

function decodeBase64Url(encoded: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes: number[] = [];
  let bits = 0;
  let buffer = 0;

  for (const character of encoded) {
    const value = alphabet.indexOf(character);
    if (value < 0) {
      throw new Error(`Invalid base64url character: ${character}`);
    }
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
      buffer &= (1 << bits) - 1;
    }
  }
  return Uint8Array.from(bytes);
}
