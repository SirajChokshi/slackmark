/**
 * Slack Web API integrations. No request occurs until `upload()` is called.
 */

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
