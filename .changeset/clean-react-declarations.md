---
"react-blockkit": patch
---

Remove unusable declaration maps from the published tarball. The package does
not ship their referenced TypeScript sources, so consumers could not resolve
them.
