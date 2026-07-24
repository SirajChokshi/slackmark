# Changesets

This repo uses [Changesets](https://github.com/changesets/changesets) for independent package versioning and changelogs.

## When to add a changeset

Add a changeset for any user-facing or publishable change:

- Public API changes
- Behavior changes in conversion output
- Bug fixes that affect consumers
- Dependency bumps that land in published `dependencies`

Skip a changeset for docs-only, CI-only, or internal refactors that do not affect published packages.

## How to add one

From the repo root (after Integration TODO lands `@changesets/cli`):

```bash
pnpm changeset
```

Until then:

```bash
pnpm dlx @changesets/cli@2.31.1
```

Pick the affected package(s), bump type (`patch` / `minor` / `major`), and write a short summary focused on the consumer-facing why.

## Release flow

1. Merge PRs that include changeset files under `.changeset/`.
2. The `Release` workflow opens or updates a **Version Packages** PR.
3. Merging that PR publishes to npm via OIDC trusted publishing, creates git tags, and GitHub Releases.
