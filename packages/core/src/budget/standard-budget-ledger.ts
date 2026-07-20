import {
  DATA_TABLE_CELL_CHARS_MAX,
  DATA_VISUALIZATION_MAX_PER_MESSAGE,
  MARKDOWN_CUMULATIVE_MAX_CHARS,
  MAX_BLOCKS_PER_MESSAGE,
  MESSAGE_TEXT_SAFETY_MAX_CHARS,
  TABLE_CELL_CHARS_MAX,
} from "../constants.js";
import type { BudgetClaim, BudgetLedger, BudgetSnapshot } from "../types.js";

export interface StandardBudgetLedgerOptions {
  /**
   * When false, chart/table/markdown/total caps are not enforced (used while
   * emitting a document that will be split into per-message budgets later).
   */
  readonly enforceResourceCaps?: boolean;
}

/**
 * O(1) running-total budget tracker for a single Slack message.
 */
export class StandardBudgetLedger implements BudgetLedger {
  readonly maxBlocks: number;
  private readonly enforceResourceCaps: boolean;
  private blocks: number;
  private tableChars: number;
  private dataTableChars: number;
  private markdownChars: number;
  private charts: number;
  private totalChars: number;

  constructor(maxBlocks: number = MAX_BLOCKS_PER_MESSAGE, options?: StandardBudgetLedgerOptions) {
    this.maxBlocks = maxBlocks;
    this.enforceResourceCaps = options?.enforceResourceCaps ?? true;
    this.blocks = 0;
    this.tableChars = 0;
    this.dataTableChars = 0;
    this.markdownChars = 0;
    this.charts = 0;
    this.totalChars = 0;
  }

  tryReserveBlocks(count: number): boolean {
    if (this.blocks + count > this.maxBlocks) {
      return false;
    }
    this.blocks += count;
    return true;
  }

  tryReserveTableChars(chars: number): boolean {
    if (this.enforceResourceCaps && this.tableChars + chars > TABLE_CELL_CHARS_MAX) {
      return false;
    }
    this.tableChars += chars;
    return true;
  }

  tryReserveDataTableChars(chars: number): boolean {
    if (this.enforceResourceCaps && this.dataTableChars + chars > DATA_TABLE_CELL_CHARS_MAX) {
      return false;
    }
    this.dataTableChars += chars;
    return true;
  }

  tryReserveMarkdownChars(chars: number): boolean {
    if (this.enforceResourceCaps && this.markdownChars + chars > MARKDOWN_CUMULATIVE_MAX_CHARS) {
      return false;
    }
    this.markdownChars += chars;
    return true;
  }

  tryReserveChart(): boolean {
    if (this.enforceResourceCaps && this.charts + 1 > DATA_VISUALIZATION_MAX_PER_MESSAGE) {
      return false;
    }
    this.charts += 1;
    return true;
  }

  tryReserveTotalChars(chars: number): boolean {
    if (this.enforceResourceCaps && this.totalChars + chars > MESSAGE_TEXT_SAFETY_MAX_CHARS) {
      return false;
    }
    this.totalChars += chars;
    return true;
  }

  tryReserveClaim(claim: BudgetClaim | undefined): boolean {
    if (claim === undefined) {
      return true;
    }
    const nextBlocks = this.blocks + (claim.blocks ?? 0);
    const nextTable = this.tableChars + (claim.tableChars ?? 0);
    const nextData = this.dataTableChars + (claim.dataTableChars ?? 0);
    const nextMd = this.markdownChars + (claim.markdownChars ?? 0);
    const nextCharts = this.charts + (claim.chart === true ? 1 : 0);
    const nextTotal = this.totalChars + (claim.totalChars ?? 0);

    if (nextBlocks > this.maxBlocks) return false;
    if (this.enforceResourceCaps) {
      if (nextTable > TABLE_CELL_CHARS_MAX) return false;
      if (nextData > DATA_TABLE_CELL_CHARS_MAX) return false;
      if (nextMd > MARKDOWN_CUMULATIVE_MAX_CHARS) return false;
      if (nextCharts > DATA_VISUALIZATION_MAX_PER_MESSAGE) return false;
      if (nextTotal > MESSAGE_TEXT_SAFETY_MAX_CHARS) return false;
    }

    this.blocks = nextBlocks;
    this.tableChars = nextTable;
    this.dataTableChars = nextData;
    this.markdownChars = nextMd;
    this.charts = nextCharts;
    this.totalChars = nextTotal;
    return true;
  }

  remainingBlocks(): number {
    return this.maxBlocks - this.blocks;
  }

  snapshot(): BudgetSnapshot {
    return {
      blocks: this.blocks,
      tableChars: this.tableChars,
      dataTableChars: this.dataTableChars,
      markdownChars: this.markdownChars,
      charts: this.charts,
      totalChars: this.totalChars,
    };
  }

  resetForNewMessage(): void {
    this.blocks = 0;
    this.tableChars = 0;
    this.dataTableChars = 0;
    this.markdownChars = 0;
    this.charts = 0;
    this.totalChars = 0;
  }
}
