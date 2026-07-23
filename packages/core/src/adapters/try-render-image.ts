import type { ImageBlock } from "../blocks/types.js";
import type { ConversionContext } from "../budget/conversion-context.js";
import { IMAGE_URL_MAX_CHARS } from "../constants.js";
import type { ImageRenderer, RenderRequest, SlackUploader } from "../types.js";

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
  for (const renderer of ctx.config.renderers) {
    let canRender: boolean;
    try {
      canRender = renderer.canRender(request);
    } catch (error) {
      addFailure(ctx, nodeType, "image.canRender", `Renderer check failed: ${errorMessage(error)}`);
      continue;
    }
    if (!canRender) {
      continue;
    }

    let result: Awaited<ReturnType<ImageRenderer["render"]>>;
    try {
      result = await renderer.render(request);
    } catch (error) {
      addFailure(ctx, nodeType, "image.render", `Renderer failed: ${errorMessage(error)}`);
      continue;
    }
    if (result === null) {
      addFailure(ctx, nodeType, "image.render", "Renderer declined request");
      continue;
    }

    if (result.kind === "url") {
      if (result.imageUrl.length > IMAGE_URL_MAX_CHARS) {
        addFailure(ctx, nodeType, "image.url", "Renderer URL exceeds 3000 chars");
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
      addFailure(ctx, nodeType, "image.bytes", "Bytes renderer requires options.uploader");
      continue;
    }

    let uploaded: { readonly fileId: string };
    try {
      uploaded = await uploader.upload(result);
    } catch (error) {
      addFailure(ctx, nodeType, "image.bytes", `Slack upload failed: ${errorMessage(error)}`);
      continue;
    }
    return {
      type: "image",
      alt_text: clampImageText(result.altText, ctx, "alt_text"),
      slack_file: { id: uploaded.fileId },
    };
  }
  return undefined;
}

function addFailure(ctx: ConversionContext, nodeType: string, from: string, reason: string): void {
  ctx.degradations.add({
    nodeType,
    from,
    to: "skip",
    reason,
    path: ctx.path,
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
