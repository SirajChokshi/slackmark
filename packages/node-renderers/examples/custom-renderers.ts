import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type BytesImageRenderer,
  type OperationContext,
  type RenderRequest,
  type SlackUploader,
  type UploadReceipt,
} from "slackmark";
import { KrokiRenderer } from "slackmark/renderers";
import { createNodeConverter } from "slackmark-node";

class FixturePlantUmlBytesRenderer implements BytesImageRenderer {
  readonly id = "fixture-plantuml-bytes";
  readonly output = "bytes";

  canRender(request: RenderRequest): boolean {
    return request.lang === "plantuml";
  }

  render(_request: RenderRequest, _context: OperationContext): Promise<BytesImage> {
    return Promise.resolve({
      kind: "bytes",
      data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      mimeType: "image/png",
      filename: "plantuml.png",
    });
  }
}

class FixtureUploader implements SlackUploader {
  upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    const receipt: UploadReceipt = {
      kind: "upload",
      provider: "fixture",
      phase: UploadPhase.Completed,
      fileId: "FFIXTURE1",
      shared: false,
      processing: UploadProcessing.NotRequested,
      retrySafety: RetrySafety.Never,
    };
    return Promise.resolve({ fileId: "FFIXTURE1", receipt });
  }
}

const urlConverter = createNodeConverter({
  additionalRenderers: [new KrokiRenderer()],
});
try {
  const result = await urlConverter.convert("~~~plantuml\nAlice -> Bob: URL\n~~~");
  if (!result.blocks.some((block) => block.type === "image")) {
    throw new Error("Custom URL renderer did not emit an image");
  }
} finally {
  await urlConverter.close();
}

const bytesConverter = createNodeConverter({
  additionalRenderers: [new FixturePlantUmlBytesRenderer()],
  uploader: new FixtureUploader(),
});
try {
  const result = await bytesConverter.convert("~~~plantuml\nAlice -> Bob: bytes\n~~~");
  if (result.receipts.length !== 1) {
    throw new Error("Custom bytes renderer did not emit a receipt");
  }
} finally {
  await bytesConverter.close();
}
