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
});
