/**
 * Complete, hardened version of the bytes renderer in "Custom renderers": a
 * BytesImageRenderer that POSTs PlantUML source to a private rendering service
 * and returns PNG bytes, with the endpoint, redirects, content type and body
 * size all bounded.
 *
 * The docs excerpt the `#region` spans below.
 */
import { FetchSlackUploader } from "slackmark/slack";
import type { BytesImage, BytesImageRenderer, OperationContext, RenderRequest } from "slackmark";
import { createNodeConverter } from "slackmark-node";

/** Slack rejects files above 1 GB; this service is capped far lower on purpose. */
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Errors expose fixed codes and stages only — never the endpoint's response
 * body or the PlantUML source, both of which can carry caller data.
 */
export class PlantUmlRenderError extends Error {
  readonly code: string;
  readonly stage: string;
  readonly retryable: boolean;
  readonly rendererId: string;

  constructor(code: string, stage: string, retryable: boolean) {
    super("PlantUML rendering failed");
    this.name = "PlantUmlRenderError";
    this.code = code;
    this.stage = stage;
    this.retryable = retryable;
    this.rendererId = "plantuml-bytes";
  }
}

// #region shape
export class PlantUmlBytesRenderer implements BytesImageRenderer {
  readonly id = "plantuml-bytes";
  readonly output = "bytes";
  private readonly endpoint: URL;
  private readonly authorization: string;

  constructor(endpoint: string, token: string) {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:" || parsed.username !== "" || parsed.password !== "") {
      throw new Error("PlantUML endpoint must be credential-free HTTPS");
    }
    this.endpoint = parsed;
    this.authorization = `Bearer ${token}`;
  }

  canRender(request: RenderRequest): boolean {
    return request.lang === "plantuml";
  }

  async render(request: RenderRequest, context: OperationContext): Promise<BytesImage> {
    const response = await send(this.endpoint, this.authorization, request, context);
    return {
      kind: "bytes",
      data: await readCappedBody(response),
      mimeType: "image/png",
      filename: "plantuml.png",
    };
  }
}
// #endregion shape

// #region checks
/** Refuses redirects, then re-checks the origin actually reached and the content type. */
async function send(
  endpoint: URL,
  authorization: string,
  request: RenderRequest,
  context: OperationContext,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: { authorization, "content-type": "text/plain; charset=utf-8" },
      body: request.source,
      signal: context.signal ?? null,
    });
  } catch {
    throw new PlantUmlRenderError("plantuml_transport", "render", true);
  }
  if (new URL(response.url).origin !== endpoint.origin) {
    throw new PlantUmlRenderError("plantuml_origin", "validation", false);
  }
  if (!response.ok) {
    throw new PlantUmlRenderError("plantuml_http", "render", response.status >= 500);
  }
  if (response.headers.get("content-type")?.split(";")[0] !== "image/png") {
    throw new PlantUmlRenderError("plantuml_content_type", "validation", false);
  }
  return response;
}
// #endregion checks

/** Streams the body so an oversized response is abandoned, not buffered whole. */
async function readCappedBody(response: Response): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BYTES) {
    await response.body?.cancel();
    throw new PlantUmlRenderError("plantuml_output_limit", "validation", false);
  }
  if (response.body === null) {
    throw new PlantUmlRenderError("plantuml_empty_body", "validation", false);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const item = await reader.read();
    if (item.done) break;
    total += item.value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new PlantUmlRenderError("plantuml_output_limit", "validation", false);
    }
    chunks.push(item.value);
  }
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}

// #region wiring
export const converter = createNodeConverter({
  additionalRenderers: [
    new PlantUmlBytesRenderer(
      requiredEnvironment("PLANTUML_RENDER_URL"),
      requiredEnvironment("PLANTUML_RENDER_TOKEN"),
    ),
  ],
  uploader: new FetchSlackUploader({ token: requiredEnvironment("SLACK_BOT_TOKEN") }),
});
// #endregion wiring

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${name} is required`);
  }
  return value;
}
