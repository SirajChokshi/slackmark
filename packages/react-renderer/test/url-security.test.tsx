import { render } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlockKit } from "../src/index.js";

const SAFE_URL = "https://example.test/path?q=%22quoted%22&x=1";
const UNSAFE_SCHEME_URLS = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "data:image/svg+xml,<svg onload=alert(1)>",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "//example.test/protocol-relative",
  "java&#x73;cript:alert(1)",
] as const;
const CONTROL_URLS = [
  "\nhttps://example.test/leading-control",
  "https://example.test/\u0000embedded-control",
  "https://example.test/\u001fembedded-control",
  "https://example.test/\u0085c1-control",
  "https://example.test/\ufffdreplacement",
] as const;

function directUrlSurfaceData(url: string): readonly unknown[] {
  return [
    {
      type: "actions",
      elements: [
        {
          type: "button",
          text: { type: "plain_text", text: "Button link" },
          url,
        },
      ],
    },
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "link", text: "Rich link", url },
            {
              type: "date",
              timestamp: 1_700_000_000,
              format: "{date_num}",
              url,
            },
          ],
        },
      ],
    },
    {
      type: "video",
      alt_text: "Video thumbnail",
      thumbnail_url: url,
      title: { type: "plain_text", text: "Video link" },
      title_url: url,
      video_url: url,
    },
    {
      type: "image",
      alt_text: "Image block",
      image_url: url,
    },
    {
      type: "task_card",
      task_id: "source",
      title: "Task",
      status: "complete",
      sources: [{ type: "url", text: "Task source", url }],
    },
  ];
}

function urlSurfaceData(url: string): readonly unknown[] {
  return [
    ...directUrlSurfaceData(url),
    {
      type: "section",
      text: { type: "mrkdwn", text: `<${url}|Mrkdwn link>` },
    },
    {
      type: "markdown",
      text: `[Markdown link](${url}) ![Markdown image](${url})`,
    },
  ];
}

function emptyLinkLabelData(): readonly unknown[] {
  return [
    {
      type: "markdown",
      text: [
        "[](javascript:alert(1))",
        "[&#0;](data:text/html,markdown)",
        "<https://safe.example/markdown|>",
      ].join(" "),
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: [
          "<javascript:alert(2)|>",
          "<data:text/html,mrkdwn|\u0000>",
          "<https://safe.example/mrkdwn|>",
        ].join(" "),
      },
    },
    {
      type: "rich_text",
      elements: [
        {
          type: "rich_text_section",
          elements: [
            { type: "link", text: "", url: "vbscript:msgbox(1)" },
            { type: "link", text: "\u0000", url: "https://safe.example/rich" },
            { type: "link", text: "", url: "" },
          ],
        },
      ],
    },
  ];
}

function angleWrappedLinkSource(prefix = ""): string {
  return [
    `${prefix}<[label](https://example.test/labeled)>`,
    "<[**nested**](https://example.test/nested)>",
    "&lt;[encoded](https://example.test/encoded)&gt;",
    "<[<https://inner.example|inner>](https://example.test/outer)>",
    "<&#91;protected](https://example.test/protected)>",
    "<[](javascript:alert(9))>",
  ].join(" ");
}

describe("rendered URL safety", () => {
  it("keeps every safe link and image source constrained to inert attributes", () => {
    const { container } = render(<BlockKit data={urlSurfaceData(SAFE_URL)} />);
    const links = [...container.querySelectorAll("a")];
    const images = [...container.querySelectorAll("img")];

    // Eight content links, the video block's play control (video_url) and the
    // image block's "Open in new window" toolbar link — the only one allowed a
    // new window (with noreferrer).
    expect(links).toHaveLength(10);
    for (const link of links) {
      expect(link.getAttribute("href")).toBe(SAFE_URL);
      expect(link.getAttribute("rel")).toBe("noreferrer");
      expect(link.getAttribute("target")).toBe(
        link.getAttribute("aria-label") === "Open in new window" ? "_blank" : null,
      );
    }
    expect(images).toHaveLength(2);
    expect(images.map((image) => image.getAttribute("src"))).toEqual([SAFE_URL, SAFE_URL]);
    expect(images.map((image) => image.getAttribute("alt"))).toEqual([
      "Video thumbnail",
      "Image block",
    ]);
  });

  it.each(UNSAFE_SCHEME_URLS)("drops unsafe scheme URL %j from every attribute", (url) => {
    const { container } = render(<BlockKit data={urlSurfaceData(url)} />);

    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[href]")).toBeNull();
    expect(container.querySelector("[src]")).toBeNull();
    expect(container.querySelector("button")).toBeTruthy();
    expect(container.querySelector('[role="img"][aria-label="Image block"]')).toBeTruthy();
    expect(container.textContent).toContain("Task source");
  });

  it.each(CONTROL_URLS)("drops control-bearing direct URL %j from every attribute", (url) => {
    const { container } = render(
      <BlockKit
        data={[
          ...directUrlSurfaceData(url),
          {
            type: "section",
            text: { type: "mrkdwn", text: `<${url}|Mrkdwn link>` },
          },
        ]}
      />,
    );

    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[href]")).toBeNull();
    expect(container.querySelector("[src]")).toBeNull();
  });

  it("allows mail links but never treats them as image sources", () => {
    const mailto = "mailto:security@example.test";
    const { container } = render(<BlockKit data={urlSurfaceData(mailto)} />);

    expect(container.querySelectorAll(`a[href="${mailto}"]`)).toHaveLength(9);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("[src]")).toBeNull();
    expect(container.querySelector('[role="img"][aria-label="Image block"]')).toBeTruthy();
  });

  it("keeps malformed schemes inert and avoids nested anchors", () => {
    const markdown = [
      "[encoded scheme](java&#x73;cript:alert(1))",
      "&lt;https://encoded.example|encoded&gt;",
      String.raw`\<https://escaped.example|escaped>`,
      "<https://unterminated.example|unterminated",
      "[<https://inner.example|inner>](https://outer.example)",
    ].join(" ");
    const { container } = render(
      <BlockKit
        data={[
          { type: "markdown", text: markdown },
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: "&lt;https://encoded.example|encoded&gt; <java&#x73;cript:alert(1)|bad>",
            },
          },
        ]}
      />,
    );
    const links = [...container.querySelectorAll("a")];

    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["https://encoded.example|encoded", "https://encoded.example|encoded"],
      ["https://escaped.example|escaped>", "https://escaped.example|escaped>"],
      ["https://unterminated.example|unterminated", "https://unterminated.example|unterminated"],
      ["https://outer.example", "inner"],
    ]);
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(links[3]?.querySelector("a")).toBeNull();
    expect(container.textContent).toContain("<https://encoded.example|encoded>");
    expect(container.textContent).toContain("<https://escaped.example|escaped>");
  });

  it.each([
    ["without a BOM", ""],
    ["with a leading BOM", "\uFEFF"],
  ])("keeps exact angle-wrapped labeled links active %s", (_name, prefix) => {
    const { container } = render(
      <BlockKit data={[{ type: "markdown", text: angleWrappedLinkSource(prefix) }]} />,
    );
    const links = [...container.querySelectorAll("a")];

    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["https://example.test/labeled", "label"],
      ["https://example.test/nested", "nested"],
      ["https://example.test/encoded", "encoded"],
      ["https://example.test/outer", "inner"],
    ]);
    expect(links[1]?.querySelector("strong")?.textContent).toBe("nested");
    expect(links[3]?.querySelector("a")).toBeNull();
    expect(container.querySelector('a[href="https://example.test/protected"]')).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.textContent).toContain("<[protected](https://example.test/protected)>");
    expect(container.textContent).toContain("<javascript:alert(9)>");
    expect(container.textContent).not.toContain("\uFEFF");
  });

  it("keeps empty and malformed link labels visible without restoring unsafe hrefs", () => {
    const { container } = render(<BlockKit data={emptyLinkLabelData()} />);
    const links = [...container.querySelectorAll("a")];

    expect(links.map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["https://safe.example/markdown", "https://safe.example/markdown"],
      ["https://safe.example/mrkdwn", "https://safe.example/mrkdwn"],
      ["https://safe.example/rich", "https://safe.example/rich"],
    ]);
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.querySelector('a[href^="data:"]')).toBeNull();
    expect(container.querySelector('a[href^="vbscript:"]')).toBeNull();
    for (const fallback of [
      "javascript:alert(1)",
      "data:text/html,markdown",
      "javascript:alert(2)",
      "data:text/html,mrkdwn",
      "vbscript:msgbox(1)",
      "link",
    ]) {
      expect(container.textContent).toContain(fallback);
    }
  });

  it("server-renders non-empty inert fallbacks for empty link labels", () => {
    const html = renderToStaticMarkup(<BlockKit data={emptyLinkLabelData()} />);

    expect(html).toContain("javascript:alert(1)");
    expect(html).toContain("data:text/html,mrkdwn");
    expect(html).toContain("vbscript:msgbox(1)");
    expect(html).not.toMatch(/href="(?:javascript|data|vbscript):/);
    expect(html).not.toMatch(/<a\b[^>]*>\s*<\/a>/);
  });

  it("server-renders angle-wrapped labeled links without activating protected or unsafe URLs", () => {
    const html = renderToStaticMarkup(
      <BlockKit data={[{ type: "markdown", text: angleWrappedLinkSource("\uFEFF") }]} />,
    );

    expect(html.match(/<a\b/g)).toHaveLength(4);
    expect(html).toContain('href="https://example.test/labeled"');
    expect(html).toContain('href="https://example.test/nested"');
    expect(html).toContain('href="https://example.test/encoded"');
    expect(html).toContain('href="https://example.test/outer"');
    expect(html).not.toContain('href="https://example.test/protected"');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toMatch(/<a\b[^>]*>\s*<\/a>/);
  });

  it("server-escapes URL delimiters and omits unsafe image sources", () => {
    const delimiterUrl = `https://example.test/"<tag>|\\path?x=1&y=2`;
    const html = renderToStaticMarkup(
      <BlockKit
        data={[
          {
            type: "rich_text",
            elements: [
              {
                type: "rich_text_section",
                elements: [{ type: "link", text: "Delimited", url: delimiterUrl }],
              },
            ],
          },
          {
            type: "image",
            alt_text: 'Unsafe "image" <source>',
            image_url: "data:image/svg+xml,<svg onload=alert(1)>",
          },
        ]}
      />,
    );

    expect(html).toContain('href="https://example.test/&quot;&lt;tag&gt;|\\path?x=1&amp;y=2"');
    expect(html).toContain('aria-label="Unsafe &quot;image&quot; &lt;source&gt;"');
    expect(html).not.toContain("<img");
    expect(html).not.toContain("data:image");
  });

  it("hydrates hostile links and image sources without nested anchors or recovery", async () => {
    const element = (
      <BlockKit
        data={[
          {
            type: "markdown",
            text: "[<https://inner.example|inner>](https://outer.example)",
          },
          {
            type: "image",
            alt_text: "Unsafe hydrated image",
            image_url: "javascript:alert(1)",
          },
          {
            type: "video",
            alt_text: "Unsafe hydrated thumbnail",
            thumbnail_url: "data:image/svg+xml,<svg onload=alert(1)>",
            title: { type: "plain_text", text: "Unsafe hydrated video" },
            video_url: "vbscript:msgbox(1)",
          },
        ]}
      />
    );
    const container = document.createElement("div");
    const recoverableErrors: unknown[] = [];
    const serverHtml = renderToString(element);
    container.innerHTML = serverHtml;

    const root = hydrateRoot(container, element, {
      onRecoverableError(error) {
        recoverableErrors.push(error);
      },
    });
    await act(async () => {});

    const links = container.querySelectorAll("a");
    expect(serverHtml.match(/<a\b/g)).toHaveLength(1);
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("https://outer.example");
    expect(links[0]?.querySelector("a")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(
      container.querySelector('[role="img"][aria-label="Unsafe hydrated image"]'),
    ).toBeTruthy();
    expect(recoverableErrors).toEqual([]);

    await act(async () => {
      root.unmount();
    });
  });

  it("hydrates non-empty inert fallbacks for empty link labels without recovery", async () => {
    const element = <BlockKit data={emptyLinkLabelData()} />;
    const container = document.createElement("div");
    const recoverableErrors: unknown[] = [];
    const serverHtml = renderToString(element);
    container.innerHTML = serverHtml;

    const root = hydrateRoot(container, element, {
      onRecoverableError(error) {
        recoverableErrors.push(error);
      },
    });
    await act(async () => {});

    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(container.querySelector('a[href^="data:"]')).toBeNull();
    expect(container.querySelector('a[href^="vbscript:"]')).toBeNull();
    expect([...container.querySelectorAll("a")].every((link) => link.textContent !== "")).toBe(
      true,
    );
    expect(container.textContent).toContain("javascript:alert(1)");
    expect(container.textContent).toContain("data:text/html,mrkdwn");
    expect(recoverableErrors).toEqual([]);

    await act(async () => {
      root.unmount();
    });
  });

  it("hydrates angle-wrapped labeled links without nested anchors or recovery", async () => {
    const element = (
      <BlockKit data={[{ type: "markdown", text: angleWrappedLinkSource("\uFEFF") }]} />
    );
    const container = document.createElement("div");
    const recoverableErrors: unknown[] = [];
    container.innerHTML = renderToString(element);

    const root = hydrateRoot(container, element, {
      onRecoverableError(error) {
        recoverableErrors.push(error);
      },
    });
    await act(async () => {});

    expect(
      [...container.querySelectorAll("a")].map((link) => [
        link.getAttribute("href"),
        link.textContent,
      ]),
    ).toEqual([
      ["https://example.test/labeled", "label"],
      ["https://example.test/nested", "nested"],
      ["https://example.test/encoded", "encoded"],
      ["https://example.test/outer", "inner"],
    ]);
    expect(container.querySelector('a[href="https://example.test/protected"]')).toBeNull();
    expect(container.querySelector('a[href^="javascript:"]')).toBeNull();
    expect(recoverableErrors).toEqual([]);

    await act(async () => {
      root.unmount();
    });
  });
});
