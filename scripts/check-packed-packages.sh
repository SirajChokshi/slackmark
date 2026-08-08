#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
TEMP=$(mktemp -d)
slackmark_tarball="" react_blockkit_tarball="" slackmark_node_tarball=""
trap 'rm -rf "$TEMP"' EXIT
run() { printf "+ "; printf "%q " "$@"; printf "\n"; "$@"; }
rejects() {
  printf "+ expect failure: "; printf "%q " "$@"; printf "\n"
  if "$@"; then
    echo "Expected command to fail" >&2
    return 1
  fi
}

run node --input-type=module -e \
  'const { assertNoCanarySecrets } = await import(process.argv[1]); assertNoCanarySecrets(process.env);' \
  "file://$ROOT/scripts/slack-canary-runtime.mjs"
run node --test "$ROOT/scripts/slack-canary-runtime.test.mjs"

run pnpm --dir "$ROOT" --filter "./packages/*" run --if-present build

pack_package() {
  local package=$1 directory attw_args pack_dir tarballs tarball
  case "$package" in
    slackmark) directory="$ROOT/packages/core"; attw_args=(--profile esm-only) ;;
    # attw treats CSS as JS; the packed ESM consumer below validates the supported import.
    react-blockkit) directory="$ROOT/packages/react-renderer"; attw_args=(--exclude-entrypoints ./styles.css --) ;;
    slackmark-node) directory="$ROOT/packages/node-renderers"; attw_args=(--profile esm-only) ;;
    *) echo "Unknown package: $package" >&2; return 1 ;;
  esac

  echo "::group::Pack and validate $package"
  pack_dir="$TEMP/packs/$package"
  mkdir -p "$pack_dir"
  run pnpm --dir "$directory" pack --pack-destination "$pack_dir"
  tarballs=("$pack_dir"/*.tgz)
  if [[ ${#tarballs[@]} -ne 1 || ! -f "${tarballs[0]}" ]]; then
    echo "Expected exactly one $package tarball, found ${#tarballs[@]}" >&2
    return 1
  fi
  tarball=${tarballs[0]}
  run pnpm --dir "$ROOT" dlx publint@0.3.21 --strict "$tarball"
  run pnpm --dir "$ROOT" dlx @arethetypeswrong/cli@0.18.5 "${attw_args[@]}" "$tarball"
  printf -v "${package//-/_}_tarball" "%s" "$tarball"
  echo "::endgroup::"
}

for package in slackmark react-blockkit slackmark-node; do pack_package "$package"; done

echo "::group::Validate packed react-blockkit declarations"
while IFS= read -r entry; do
  case "$entry" in
    *.d.ts.map | *.d.cts.map)
      echo "Unexpected declaration map in react-blockkit tarball: $entry" >&2
      exit 1
      ;;
  esac
done < <(tar -tzf "$react_blockkit_tarball")
run cmp \
  <(tar -xOf "$react_blockkit_tarball" package/dist/index.d.ts) \
  <(tar -xOf "$react_blockkit_tarball" package/dist/index.d.cts)
echo "::endgroup::"

echo "::group::Typecheck and bundle packed slackmark consumer"
mkdir "$TEMP/core-consumer"
cd "$TEMP/core-consumer"
run npm init -y
run npm install --ignore-scripts "$slackmark_tarball" typescript@7.0.2 esbuild@0.28.1
run cp "$ROOT/.github/fixtures/slackmark-packed/index.txt" index.mts
run npx tsc --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess \
  --noPropertyAccessFromIndexSignature --verbatimModuleSyntax \
  --module NodeNext --moduleResolution NodeNext --target ES2023 --lib ES2023,DOM index.mts
run npx tsc --noEmit --strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess \
  --noPropertyAccessFromIndexSignature --verbatimModuleSyntax \
  --module ESNext --moduleResolution Bundler --target ES2023 --lib ES2023,DOM index.mts
run npx esbuild index.mts --bundle --format=esm --platform=browser \
  --target=es2023 --outfile=dist/index.js
cat > smoke-entry.mjs <<'EOF'
export * from "slackmark";
EOF
slackmark_version=$(node -p 'require(process.argv[1]).version' \
  "$TEMP/core-consumer/node_modules/slackmark/package.json")
smoke_args=(
  --core-entry "$TEMP/core-consumer/smoke-entry.mjs"
  --artifact-label "slackmark@$slackmark_version"
)
if [[ ${SLACKMARK_BLOCKS_VALIDATE:-0} == 1 ]]; then
  smoke_args+=(--validate-live)
elif [[ ${SLACKMARK_BLOCKS_VALIDATE:-0} != 0 ]]; then
  echo "SLACKMARK_BLOCKS_VALIDATE must be 0 or 1" >&2
  exit 1
fi
run node "$ROOT/scripts/pipeline-smoke.mjs" "${smoke_args[@]}"
echo "::endgroup::"

echo "::group::Typecheck and bundle packed react-blockkit CSS consumer"
mkdir "$TEMP/react-consumer"
cd "$TEMP/react-consumer"
run npm init -y
run npm install --ignore-scripts \
  "$react_blockkit_tarball" \
  @types/react@18.2.79 \
  esbuild@0.28.1 \
  react@18.2.0 \
  react-dom@18.2.0 \
  typescript@7.0.2
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/index.txt" index.ts
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/index.txt" index.mts
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/index.txt" index.cts
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/runtime.txt" runtime.mjs
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/universal.txt" universal.ts
run node -e '
const manifest = require(process.argv[1]);
const bundleOnly = [
  "mdast-util-from-markdown",
  "mdast-util-gfm",
  "micromark-core-commonmark",
  "micromark-extension-gfm",
  "micromark-util-decode-string",
];
const duplicated = bundleOnly.filter((name) => Object.hasOwn(manifest.dependencies ?? {}, name));
if (duplicated.length > 0) {
  throw new Error(`Bundled parser dependencies also ship in dependencies: ${duplicated.join(", ")}`);
}
' "$TEMP/react-consumer/node_modules/react-blockkit/package.json"
run node "$ROOT/scripts/generate-bundled-notices.mjs" --verify-artifact \
  "$TEMP/react-consumer/node_modules/react-blockkit/dist/index.js.map" \
  "$TEMP/react-consumer/node_modules/react-blockkit/THIRD_PARTY_NOTICES.md" \
  "$ROOT/packages/react-renderer/THIRD_PARTY_NOTICES.md"
run node -e '
const { readFileSync, writeFileSync } = require("node:fs");
const source = readFileSync(process.argv[1], "utf8");
const corruptions = [
  ["Copyright (c) Meta Platforms, Inc. and affiliates.", "Copyright (c) Deliberately corrupted"],
  ["Permission is hereby granted, free of charge", "Permission is hereby granted, only after a fee"],
];
let corrupted = source;
for (const [required, replacement] of corruptions) {
  if (!corrupted.includes(required)) {
    throw new Error(`Notice fixture is missing required text: ${required}`);
  }
  corrupted = corrupted.replace(required, replacement);
}
writeFileSync(process.argv[2], corrupted);
' \
  "$TEMP/react-consumer/node_modules/react-blockkit/THIRD_PARTY_NOTICES.md" \
  "$TEMP/react-consumer/CORRUPTED_THIRD_PARTY_NOTICES.md"
rejects node "$ROOT/scripts/generate-bundled-notices.mjs" --verify-artifact \
  "$TEMP/react-consumer/node_modules/react-blockkit/dist/index.js.map" \
  "$TEMP/react-consumer/CORRUPTED_THIRD_PARTY_NOTICES.md" \
  "$ROOT/packages/react-renderer/THIRD_PARTY_NOTICES.md"
run npx tsc --noEmit --noUncheckedSideEffectImports \
  --module NodeNext --moduleResolution NodeNext --skipLibCheck false --strict \
  --target ES2023 index.mts index.cts
run npx tsc --noEmit --noUncheckedSideEffectImports \
  --module ESNext --moduleResolution Bundler --skipLibCheck false --strict \
  --target ES2023 index.ts
run node runtime.mjs
run npx esbuild index.ts --bundle --platform=browser --loader:.css=css --outdir=dist/browser
run node dist/browser/index.js
run npx esbuild universal.ts --bundle --platform=neutral --format=esm \
  --conditions=worker,browser,module --main-fields=module,main \
  --define:process.env.NODE_ENV='"production"' --outfile=dist/worker.mjs
run node dist/worker.mjs
echo "::endgroup::"

echo "::group::Typecheck packed slackmark-node consumer"
mkdir "$TEMP/node-consumer"
cd "$TEMP/node-consumer"
run npm init -y
# Both tarballs verify slackmark-node's workspace:* dependency was rewritten for publication.
run npm install --ignore-scripts \
  "$slackmark_tarball" "$slackmark_node_tarball" @types/node@22 typescript@7.0.2
cat > index.mts <<'EOF'
import { createNodeConverter } from "slackmark-node";
import type { UrlImageRenderer } from "slackmark";
import { MermaidRenderer } from "slackmark-node/renderers";
import { LocalMermaidAssetLoader, PuppeteerBrowserLauncher, PuppeteerRenderRuntime } from "slackmark-node/puppeteer";

const custom: UrlImageRenderer = {
  id: "packed-custom", output: "url", canRender: ({ lang }) => lang === "dot",
  render: async () => ({ kind: "url", imageUrl: "https://images.example.test/packed.png" }),
};
const converter = createNodeConverter({ additionalRenderers: [custom], upload: { concurrency: 1 } });
const result = await converter.convert("# packed consumer", { timeoutMs: 5_000 });
result.blocks satisfies ReadonlyArray<{ readonly type: string }>;
result.receipts satisfies ReadonlyArray<{ readonly kind: "upload" }>;
const context = { signal: undefined, deadlineMs: undefined };
const runtime = new PuppeteerRenderRuntime({ launcher: new PuppeteerBrowserLauncher() });
void new MermaidRenderer({ runtime, assets: new LocalMermaidAssetLoader() });
await converter.close({ behavior: "drain", timeoutMs: 5_000 });
await runtime.close(context);
EOF
cat > tsconfig.json <<'EOF'
{"compilerOptions":{"module":"nodenext","moduleResolution":"nodenext","strict":true,"target":"es2023","lib":["es2023","dom","esnext.disposable"],"types":["node"]},"include":["index.mts"]}
EOF
run npx tsc --noEmit
echo "::endgroup::"
