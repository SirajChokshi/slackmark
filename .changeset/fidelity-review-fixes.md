---
"gfm-to-slack-react": patch
---

Fix data_table filter crash on malformed cells (every filter projection now returns a real string) and stabilize the chart width callback ref (useCallback + synchronous initial measurement, ending ResizeObserver churn on re-renders).
