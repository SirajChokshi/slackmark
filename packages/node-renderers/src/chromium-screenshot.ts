import type { Page } from "puppeteer";
import { isOperationError, type OperationContext } from "slackmark";

import { isNodeRenderError, NodeRenderError, NodeRenderErrorCode } from "./errors.js";
import type { ImageLimits } from "./image-output.js";
import type { RenderRuntime } from "./puppeteer-render-runtime.js";

const LAYOUT_ERROR_OPTIONS = { stage: "layout", retryable: false } as const;

export async function renderChromiumScreenshot(
  runtime: RenderRuntime,
  context: OperationContext,
  deviceScaleFactor: number,
  backgroundColor: string,
  imageLimits: ImageLimits,
  dimensionErrorMessage: string,
  renderErrorMessage: string,
  renderPage: (page: Page) => Promise<string>,
  renderFailurePolicy: "all" | "caused",
): Promise<Uint8Array> {
  try {
    return await runtime.run(async (browserContext) => {
      const page = await browserContext.newPage();
      await page.setViewport({ width: 1280, height: 720, deviceScaleFactor });
      const selector = await renderPage(page);
      const element = await page.$(selector);
      const box = await element?.boundingBox();
      if (element === null || box === null || box === undefined) {
        throw new Error("Screenshot element is missing or has no dimensions");
      }
      if (
        Math.ceil(box.width * deviceScaleFactor) > imageLimits.maxWidth ||
        Math.ceil(box.height * deviceScaleFactor) > imageLimits.maxHeight
      ) {
        throw new NodeRenderError(
          NodeRenderErrorCode.DimensionLimit,
          dimensionErrorMessage,
          LAYOUT_ERROR_OPTIONS,
        );
      }
      return element.screenshot({ type: "png", omitBackground: backgroundColor === "transparent" });
    }, context);
  } catch (error) {
    if (
      isOperationError(error) ||
      (isNodeRenderError(error) &&
        (error.code !== NodeRenderErrorCode.RenderFailed ||
          (renderFailurePolicy === "caused" && error.cause === undefined)))
    ) {
      throw error;
    }
    throw new NodeRenderError(NodeRenderErrorCode.RenderFailed, renderErrorMessage);
  }
}
