export interface ChangelogItem {
  readonly text: string;
}

export interface ChangelogSection {
  readonly items: readonly ChangelogItem[];
  readonly title: string;
}

export interface ChangelogRelease {
  readonly sections: readonly ChangelogSection[];
  readonly version: string;
}

export interface ParsedChangelog {
  readonly packageName: string;
  readonly releases: readonly ChangelogRelease[];
}

/** Minimal parser for Changesets-style package CHANGELOG.md files. */
export function parseChangelog(markdown: string): ParsedChangelog {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let packageName = "package";
  const releases: ChangelogRelease[] = [];
  let currentRelease: { sections: ChangelogSection[]; version: string } | undefined;
  let currentSection: { items: ChangelogItem[]; title: string } | undefined;
  let pendingItem: string | undefined;

  const flushItem = (): void => {
    if (pendingItem === undefined || currentSection === undefined) {
      return;
    }
    currentSection.items.push({ text: pendingItem.trim() });
    pendingItem = undefined;
  };

  const flushSection = (): void => {
    flushItem();
    if (currentSection === undefined || currentRelease === undefined) {
      return;
    }
    if (currentSection.items.length > 0) {
      currentRelease.sections.push({
        items: currentSection.items,
        title: currentSection.title,
      });
    }
    currentSection = undefined;
  };

  const flushRelease = (): void => {
    flushSection();
    if (currentRelease === undefined) {
      return;
    }
    if (currentRelease.sections.length > 0) {
      releases.push({
        sections: currentRelease.sections,
        version: currentRelease.version,
      });
    }
    currentRelease = undefined;
  };

  for (const line of lines) {
    const titleMatch = /^#\s+(.+)\s*$/.exec(line);
    if (titleMatch?.[1] !== undefined && currentRelease === undefined && releases.length === 0) {
      packageName = titleMatch[1].trim();
      continue;
    }

    const versionMatch = /^##\s+(.+)\s*$/.exec(line);
    if (versionMatch?.[1] !== undefined) {
      flushRelease();
      currentRelease = { sections: [], version: versionMatch[1].trim() };
      continue;
    }

    const sectionMatch = /^###\s+(.+)\s*$/.exec(line);
    if (sectionMatch?.[1] !== undefined && currentRelease !== undefined) {
      flushSection();
      currentSection = { items: [], title: sectionMatch[1].trim() };
      continue;
    }

    const itemMatch = /^-\s+(.+)\s*$/.exec(line);
    if (itemMatch?.[1] !== undefined && currentSection !== undefined) {
      flushItem();
      pendingItem = itemMatch[1];
      continue;
    }

    if (
      pendingItem !== undefined &&
      currentSection !== undefined &&
      (/^\s{2,}\S/.test(line) || line.trim() === "")
    ) {
      if (line.trim() === "") {
        continue;
      }
      pendingItem = `${pendingItem} ${line.trim()}`;
    }
  }

  flushRelease();
  return { packageName, releases };
}
