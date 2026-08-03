#!/usr/bin/env bash
set -euo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
TEMP=$(mktemp -d)
slackmark_tarball="" react_blockkit_tarball="" slackmark_node_tarball=""
trap 'rm -rf "$TEMP"' EXIT
run() { printf "+ "; printf "%q " "$@"; printf "\n"; "$@"; }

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
echo "::endgroup::"

echo "::group::Typecheck and bundle packed react-blockkit CSS consumer"
mkdir "$TEMP/react-consumer"
cd "$TEMP/react-consumer"
run npm init -y
run npm install --ignore-scripts "$react_blockkit_tarball" typescript@7.0.2 esbuild@0.28.1
run cp "$ROOT/.github/fixtures/react-blockkit-packed-css/index.txt" index.ts
run npx tsc --noEmit --noUncheckedSideEffectImports \
  --module NodeNext --moduleResolution NodeNext --target ES2023 index.ts
run npx tsc --noEmit --noUncheckedSideEffectImports \
  --module ESNext --moduleResolution Bundler --target ES2023 index.ts
run npx esbuild index.ts --bundle --platform=browser --loader:.css=css --outdir=dist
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
