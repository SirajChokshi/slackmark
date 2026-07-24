import type { BytesImage, OperationControl, SlackUploader } from "slackmark";
import { createNodeConverter } from "slackmark-node";

class ExampleUploader implements SlackUploader {
  private files: number;

  constructor() {
    this.files = 0;
  }

  upload(_image: BytesImage, _control: OperationControl): Promise<{ readonly fileId: string }> {
    this.files += 1;
    return Promise.resolve({ fileId: `F_EXAMPLE_${String(this.files)}` });
  }
}

const converter = createNodeConverter();
const operation = (timeoutMs: number): OperationControl => ({
  signal: undefined,
  deadlineMs: Date.now() + timeoutMs,
});

try {
  const result = await converter.convert(
    "```mermaid\nflowchart LR\n  Agent --> Slack\n```\n\n$$\nx^2 + y^2 = z^2\n$$",
    { control: operation(30_000), uploader: new ExampleUploader() },
  );
  if (result.degradations.length > 0) {
    throw new Error(`Example degraded: ${JSON.stringify(result.degradations)}`);
  }
  process.stdout.write(`${JSON.stringify({ blocks: result.blocks, text: result.text })}\n`);
} finally {
  await converter.close(operation(5_000));
}
