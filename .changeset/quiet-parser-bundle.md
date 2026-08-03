---
"react-blockkit": patch
---

Stop installing the Markdown parser stack twice. The parser packages remain bundled into the ESM and CommonJS builds but are no longer also installed as production dependencies.
