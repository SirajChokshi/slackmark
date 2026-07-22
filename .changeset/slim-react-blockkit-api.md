---
"react-blockkit": minor
---

BREAKING: Remove ignored component props ahead of the 0.3.0 release.

- Replace `TextProps.maxLength` by truncating `text.text` before rendering or validating it with `assertTextObjectData`.
- Replace `TextProps.path` with the `path` argument on `assertTextObjectData` when diagnostics need a custom location.
- Replace `ImageElementProps.path` with the `path` argument on `assertImageElementData`.
- Replace the ignored `path` props on `ButtonElement`, `ChoiceGroup`, `OverflowElement`, and `SelectElement` with the `path` argument on `assertInteractiveElementData`.
- CommonJS consumers now resolve a CJS declaration entry instead of the ESM declaration file.
