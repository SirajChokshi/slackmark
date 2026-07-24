# Contributing

Thanks for helping improve the SlackMark suite: `slackmark` and
`react-blockkit`.

## Prerequisites

- **Node.js** ≥ 20.19 (CI also covers 22 and 24)
- **pnpm** 11+ (see root `packageManager`)

This repo uses **oxlint** and **oxfmt**. Do not add ESLint, Prettier, or Biome.

## Setup

```bash
pnpm install
pnpm verify
```

Useful scripts (root):

| Script | Purpose |
| --- | --- |
| `pnpm build` | Build all packages |
| `pnpm test` | Run Vitest across packages |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | oxlint (type-aware) |
| `pnpm format:check` | oxfmt check |
| `pnpm verify` | Full local gate |

## Changesets (required for publishable changes)

This monorepo uses [Changesets](https://github.com/changesets/changesets) with **independent** versioning.

For any user-facing or publishable change, add a changeset in the same PR:

```bash
pnpm changeset
# until @changesets/cli is a root dep:
pnpm dlx @changesets/cli@2.31.1
```

Write a short, consumer-focused summary. Skip changesets for CI-only, docs-only, or pure internal refactors that do not affect published packages.

See [`.changeset/README.md`](.changeset/README.md).

## Pull requests

- Prefer small, focused PRs
- Include tests for behavior changes and degradation fallbacks
- Keep `packages/core` portable (no Node builtins / `process` / `Buffer` in library code)
- Fill out the PR template checklist

## Release process (maintainers)

1. PRs land on `main` with changeset files when needed
2. The `Release` workflow opens/updates a **Version Packages** PR
3. Merging that PR publishes via npm OIDC trusted publishing (`release.yml`), creates tags, and GitHub Releases

Do not set `NPM_TOKEN` for CI publish. First publish of a brand-new package name must be bootstrapped manually before Trusted Publisher can be configured — see the release PR checklist.

### `slackmark-node` release blockers

Exactly two external checks block the first release:

1. An npm owner must bootstrap the first `slackmark-node` publish before configuring the
   repository's OIDC Trusted Publisher.
2. A maintainer must prove that the shipped private-file path renders in Slack:

   ```bash
   SLACK_BOT_TOKEN=… SLACK_CHANNEL_ID=… pnpm --filter slackmark-node probe:slack-file
   ```

   Use a test app with `files:write`, `files:read`, and `chat:write`. The probe uses
   `createNodeConverter` plus `FetchSlackUploader` without `channel_id`, waits through
   `files.info` processing (`file: false` is not success), and posts the resulting
   `slack_file.id` block. It passes only with one completed, processing-verified receipt,
   no degradations, and a Slack-accepted message.

   Record the emitted channel/timestamp and confirm:

   - the block file ID exactly equals the receipt file ID;
   - exactly one message was posted;
   - rendered pixels are visible both to the posting principal and an ordinary
     non-owner channel member;
   - client/platform and both viewer roles are recorded with a screenshot or signed
     attestation;
   - whether any extra file-share message appeared (none is expected without
     `channelId`);
   - the test message and private file are removed afterward.
