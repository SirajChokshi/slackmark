---
"react-blockkit": patch
---

Prevent an unreleased packaging regression when removing duplicate parser installs: bundled Markdown dependencies keep their required license notices in the tarball without returning to the production dependency graph.
