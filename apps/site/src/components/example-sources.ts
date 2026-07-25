const REGIONS = [
  "us-east-1",
  "eu-west-1",
  "ap-south-1",
  "eu-central-1",
  "us-west-2",
  "sa-east-1",
  "ap-northeast-1",
] as const;

/**
 * 56 data rows, which is past the 50-row `table` ceiling, so `convert()` emits a
 * paginated `data_table`. Built here rather than inline in MDX because a 60-line
 * string literal in a doc page is unreadable.
 */
export const DATA_TABLE_SOURCE: string = [
  "### Error budget by region",
  "",
  "| Region | Errors | p95 |",
  "| --- | ---: | ---: |",
  ...Array.from({ length: 56 }, (_, index) => {
    const region = REGIONS[index % REGIONS.length] ?? "us-east-1";
    const suffix = String(index + 1).padStart(2, "0");
    return `| ${region}-${suffix} | ${String(((index * 37) % 400) + 5)} | ${String(((index * 53) % 300) + 120)} |`;
  }),
].join("\n");

/** Rendered twice on the compatibility page, under `latest` and under `conservative`. */
export const COMPATIBILITY_SOURCE: string =
  '#### Rollout status\n\n- [x] Canary\n- [ ] Full fleet\n\n```ts\nawait deploy("prod");\n```';

/** Rendered twice on the long-content page: once mapped, once as one `markdown` block. */
export const STRATEGY_COMPARISON_SOURCE: string =
  '## Weekly rollup\n\n```mermaid\npie\n  "us-east-1" : 412\n  "eu-west-1" : 17\n```\n\n> [!WARNING]\n> Retries still elevated.';
