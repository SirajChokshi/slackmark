# react-blockkit

## 0.2.0

### Minor Changes

- [#6](https://github.com/SirajChokshi/slackmark/pull/6) [`1c8a7cd`](https://github.com/SirajChokshi/slackmark/commit/1c8a7cdec0086809fe25ef7bf1002410b1279bcf) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Harden Block Kit rendering with complete core block coverage, safe unknown-shape fallbacks, deterministic SSR, and corrected rich-text, mrkdwn, table, chart, and accessibility behavior.

- [#10](https://github.com/SirajChokshi/slackmark/pull/10) [`5e38f5e`](https://github.com/SirajChokshi/slackmark/commit/5e38f5ebbfc88af07cc87b178f264815b5bc8309) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Match measured Slack Block Kit Builder rendering for charts, tables, and block spacing. data_visualization charts are rebuilt as width-responsive SVG with Slack's measured plot geometry, series palette, gridlines, ticks, axis labels, and legend; data_table gains the measured header bar (title, filter, icon buttons), banded grid, and pagination chrome; table blocks use the measured hairline grid, content sizing, and cell metrics; header levels, list indentation and bullet glyphs, blockquote bars, preformatted chrome, context text, and the dark message surface are corrected to measured values. Visual output changes intentionally across these blocks.

### Patch Changes

- [#11](https://github.com/SirajChokshi/slackmark/pull/11) [`016bffd`](https://github.com/SirajChokshi/slackmark/commit/016bffd65932833cf18fe99c1e08d49f78ea6a19) Thanks [@SirajChokshi](https://github.com/SirajChokshi)! - Fix data_table filter crash on malformed cells (every filter projection now returns a real string) and stabilize the chart width callback ref (useCallback + synchronous initial measurement, ending ResizeObserver churn on re-renders).
