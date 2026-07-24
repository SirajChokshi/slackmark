export const NodeConverterState = {
  Open: "open",
  Closing: "closing",
  Closed: "closed",
  CloseFailed: "close-failed",
} as const;

export type NodeConverterState = (typeof NodeConverterState)[keyof typeof NodeConverterState];

export interface NodeWorkStatus {
  readonly accepting: boolean;
  readonly active: number;
  readonly queued: number;
  readonly retainedBytes: number;
}

export interface NodeConverterStatus {
  readonly state: NodeConverterState;
  readonly activeOperations: number;
  readonly render: NodeWorkStatus;
  readonly upload: NodeWorkStatus;
}
