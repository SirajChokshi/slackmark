import slackmarkMarkdown from "../../../../packages/core/CHANGELOG.md?raw";
import reactBlockkitMarkdown from "../../../../packages/react-renderer/CHANGELOG.md?raw";
import { parseChangelog, type ParsedChangelog } from "../lib/parse-changelog.js";

export interface PackageChangelog {
  readonly packageName: "react-blockkit" | "slackmark";
  readonly parsed: ParsedChangelog;
}

export const PACKAGE_CHANGELOGS: readonly PackageChangelog[] = [
  {
    packageName: "react-blockkit",
    parsed: parseChangelog(reactBlockkitMarkdown),
  },
  {
    packageName: "slackmark",
    parsed: parseChangelog(slackmarkMarkdown),
  },
];
