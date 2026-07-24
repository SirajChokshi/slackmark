import {
  RetrySafety,
  UploadPhase,
  UploadProcessing,
  type BytesImage,
  type OperationContext,
  type SlackUploader,
  type UploadReceipt,
} from "slackmark";
import { createNodeConverter } from "slackmark-node";

class ExampleUploader implements SlackUploader {
  private files: number;

  constructor() {
    this.files = 0;
  }

  upload(
    _image: BytesImage,
    _context: OperationContext,
  ): Promise<{ readonly fileId: string; readonly receipt: UploadReceipt }> {
    this.files += 1;
    const fileId = `FEXAMPLE${String(this.files)}`;
    return Promise.resolve({
      fileId,
      receipt: {
        kind: "upload",
        provider: "example",
        phase: UploadPhase.Completed,
        fileId,
        shared: false,
        processing: UploadProcessing.NotRequested,
        retrySafety: RetrySafety.Never,
      },
    });
  }
}

const converter = createNodeConverter();

try {
  const result = await converter.convert(
    "```mermaid\nflowchart LR\n  Agent --> Slack\n```\n\n$$\nx^2 + y^2 = z^2\n$$",
    { timeoutMs: 30_000, uploader: new ExampleUploader() },
  );
  if (result.degradations.length > 0) {
    throw new Error(`Example degraded: ${JSON.stringify(result.degradations)}`);
  }
  if (result.blocks.filter((block) => block.type === "image").length !== 2) {
    throw new Error("Expected Mermaid and display math image blocks");
  }
  process.stdout.write(
    `${JSON.stringify({ blocks: result.blocks, text: result.text, receipts: result.receipts })}\n`,
  );
} finally {
  await converter.close({ behavior: "drain", timeoutMs: 5_000 });
}
