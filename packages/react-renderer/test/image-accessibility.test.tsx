import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

describe("image accessibility", () => {
  it("uses supplied descriptions and a neutral name for malformed images", () => {
    const data = {
      blocks: [
        {
          type: "image",
          image_url: "https://example.com/release.png",
          title: { type: "plain_text", text: "Release graph" },
        },
        {
          type: "image",
          image_url: 42,
          alt_text: { malformed: true },
        },
        {
          type: "video",
          video_url: "https://example.com/watch",
          thumbnail_url: "https://example.com/video.png",
          alt_text: " ",
          title: { type: "plain_text", text: "Release walkthrough" },
        },
      ],
    };

    render(<BlockKit data={data} />);

    expect(screen.getByRole("img", { name: "Release graph" }).tagName).toBe("IMG");
    expect(screen.getByRole("img", { name: "Image without description" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Release walkthrough" }).tagName).toBe("IMG");
    expect(screen.queryByRole("img", { name: /unsupported/i })).toBeNull();
  });

  it("preserves alt text on visible fallbacks for future image shapes", () => {
    const data = {
      blocks: [
        {
          type: "future_image",
          image_url: "https://example.com/architecture.png",
          alt_text: "Architecture diagram",
        },
        {
          type: "section",
          accessory: {
            type: "next_image",
            image_url: "https://example.com/status.png",
            alt_text: "Status map",
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "future_context_image",
              slack_file: { id: "F123" },
              alt_text: "",
            },
          ],
        },
      ],
    };

    render(<BlockKit data={data} />);

    const blockFallback = screen.getByRole("img", { name: "Architecture diagram" });
    const accessoryFallback = screen.getByRole("img", { name: "Status map" });
    const neutralFallback = screen.getByRole("img", {
      name: "Image without description",
    });

    expect(blockFallback.hasAttribute("data-unhandled-block")).toBe(true);
    expect(blockFallback.textContent).toBe("Architecture diagram");
    expect(accessoryFallback.getAttribute("data-unhandled-element")).toBe("next_image");
    expect(accessoryFallback.textContent).toBe("Status map");
    expect(neutralFallback.getAttribute("data-unhandled-element")).toBe("future_context_image");
    expect(neutralFallback.textContent).toBe("Image without description");
  });
});
