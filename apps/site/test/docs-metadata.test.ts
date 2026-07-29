import { describe, expect, it } from "vitest";
import { groupDocsPages, selectFirstDocsPage } from "../src/lib/docs-metadata.js";

describe("selectFirstDocsPage", () => {
  it("uses page title rather than section slug when minimum section orders tie", () => {
    const pages = [
      { order: 1, section: "alpha", title: "Zulu", slug: "alpha/zulu" },
      { order: 1, section: "zeta", title: "Alpha", slug: "zeta/alpha" },
    ];

    expect(groupDocsPages(pages)[0]?.pages[0]?.slug).toBe("alpha/zulu");
    expect(selectFirstDocsPage(pages)?.slug).toBe("zeta/alpha");
  });
});
