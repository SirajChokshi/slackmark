/**
 * Slack Web API integrations. No request occurs until `upload()` is called.
 */

// Re-exported per entry: this entry throws both, and the guards are the documented
// replacement for `instanceof` precisely because each entry carries its own class copy.
export { isConfigurationError, isOperationError } from "./errors.js";

export { FetchSlackUploader } from "./slack/fetch-slack-uploader.js";
export type {
  FetchSlackUploaderOptions,
  SlackFetch,
  SlackFetchRequestInit,
  SlackFetchResponse,
  SlackUploadClock,
  SlackUploadPollOptions,
  SlackUploadSleep,
} from "./slack/fetch-slack-uploader.js";

export {
  SlackUploadError,
  SlackUploadStage,
  isSlackUploadError,
} from "./slack/slack-upload-error.js";
export type { SlackUploadErrorDetails } from "./slack/slack-upload-error.js";
