export const UploadPhase = {
  Requested: "requested",
  Allocated: "allocated",
  Uploaded: "uploaded",
  Completed: "completed",
  Shared: "shared",
  Unknown: "unknown",
} as const;

export type UploadPhase = (typeof UploadPhase)[keyof typeof UploadPhase];

export const UploadProcessing = {
  NotRequested: "not-requested",
  Pending: "pending",
  Verified: "verified",
  Unverified: "unverified",
} as const;

export type UploadProcessing = (typeof UploadProcessing)[keyof typeof UploadProcessing];

export const RetrySafety = {
  Never: "never",
  Safe: "safe",
  MayDuplicate: "may-duplicate",
} as const;

export type RetrySafety = (typeof RetrySafety)[keyof typeof RetrySafety];

export interface UploadReceipt {
  readonly kind: "upload";
  readonly provider: string;
  readonly rendererId?: string | undefined;
  readonly filename?: string | undefined;
  readonly phase: UploadPhase;
  readonly fileId?: string | undefined;
  readonly shared: boolean;
  readonly processing: UploadProcessing;
  readonly status?: number | undefined;
  readonly retryAfterMs?: number | undefined;
  readonly providerCode?: string | undefined;
  readonly retrySafety: RetrySafety;
}
