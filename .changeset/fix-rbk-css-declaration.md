---
"react-blockkit": patch
---

Stop shipping `import "./base.css"` in the published type declarations. No `base.css` file ships in `dist/`, so `dist/index.d.ts` failed module resolution for every consumer that type-checks declarations (`skipLibCheck: false`) and for packaging checkers like `@arethetypeswrong/cli`. The stylesheet still reaches `dist/styles.css` through a Vite-only bundle entry, and CI now packs and checks `react-blockkit` with publint and attw.
