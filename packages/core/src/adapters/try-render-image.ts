import type { ImageBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import { ConfigurationError } from "../errors.js";
import type { Degradation, ImageRenderer, RenderRequest, SlackUploader } from "../types.js";

import { clampImageText } from "./inline.js";

/**
 * Try configured renderers in order and turn the first successful result into
 * a Slack image block. Failures stay scoped to the current AST node.
 */
export async function tryRenderImage(
  request: RenderRequest,
  nodeType: string,
  ctx: ConversionContext,
): Promise<ImageBlock | undefined> {
  const pendingFailures: Degradation[] = [];
  for (const renderer of ctx.config.renderers) {
    let canRender: boolean;
    try {
      canRender = renderer.canRender(request);
    } catch (error) {
      rethrowConfigurationError(error);
      pendingFailures.push(
        createFailure(
          ctx,
          nodeType,
          "image.canRender",
          `Renderer check failed: ${errorMessage(error)}`,
        ),
      );
      continue;
    }
    if (!canRender) {
      continue;
    }

    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(request);
    } catch (error) {
      rethrowConfigurationError(error);
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.render", `Renderer failed: ${errorMessage(error)}`),
      );
      continue;
    }
    if (result === null) {
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.render", "Renderer declined request"),
      );
      continue;
    }

    if (result.kind === "url") {
      if (!isValidSlackRendererImageUrl(result.imageUrl)) {
        const reason =
          result.imageUrl.length > IMAGE_URL_MAX_CHARS
            ? "Renderer URL exceeds 3000 chars"
            : "Renderer URL must be an absolute http or https URL";
        pendingFailures.push(createFailure(ctx, nodeType, "image.url", reason));
        continue;
      }
      return {
        type: "image",
        image_url: result.imageUrl,
        alt_text: clampImageText(result.altText, ctx, "alt_text"),
      };
    }

    const uploader: SlackUploader | undefined = ctx.config.uploader;
    if (uploader === undefined) {
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.bytes", "Bytes renderer requires options.uploader"),
      );
      continue;
    }

    let uploaded: { readonly fileId: string };
    try {
      uploaded = await uploader.upload(result);
    } catch (error) {
      rethrowConfigurationError(error);
      pendingFailures.push(
        createFailure(ctx, nodeType, "image.bytes", `Slack upload failed: ${errorMessage(error)}`),
      );
      continue;
    }
    return {
      type: "image",
      alt_text: clampImageText(result.altText, ctx, "alt_text"),
      slack_file: { id: uploaded.fileId },
    };
  }
  for (const failure of pendingFailures) {
    ctx.degradations.add(failure);
  }
  return undefined;
}

function createFailure(
  ctx: ConversionContext,
  nodeType: string,
  from: string,
  reason: string,
): Degradation {
  return {
    nodeType,
    from,
    to: "skip",
    reason,
    path: ctx.path,
  };
}

function isValidSlackRendererImageUrl(imageUrl: string): boolean {
  if (imageUrl.length === 0 || imageUrl.length > IMAGE_URL_MAX_CHARS) {
    return false;
  }
  try {
    const url = new URL(imageUrl);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function rethrowConfigurationError(error: unknown): void {
  if (error instanceof ConfigurationError) {
    throw error;
  }
}
