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

  it("preserves true future image shapes without classifying image-like names", () => {
    const inheritedType = Object.assign(Object.create({ type: "future_image" }), {
      alt_text: "Inherited type diagram",
      image_url: "https://example.com/inherited-type.png",
    });
    const inheritedMetadata = Object.assign(
      Object.create({
        alt_text: "Inherited metadata diagram",
        image_url: "https://example.com/inherited-metadata.png",
      }),
      {
        text: "Inherited metadata",
        type: "future_image",
      },
    );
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
        {
          type: "image_processing_status",
          alt_text: "Processing status",
          text: "Queued",
        },
        {
          type: "section",
          accessory: {
            type: "image_filter_select",
            image_url: "https://example.com/filter-job",
            text: "Sharpen",
          },
        },
        inheritedType,
        inheritedMetadata,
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

    const unrelatedBlock = document.querySelector(
      '[data-unhandled-block][data-block-type="image_processing_status"]',
    );
    const unrelatedElement = document.querySelector(
      '[data-unhandled-element="image_filter_select"]',
    );
    const inheritedTypeFallback = document.querySelector(
      '[data-unhandled-block][data-block-type="unknown"]',
    );
    const inheritedMetadataFallback = document.querySelector(
      '[data-unhandled-block][data-block-type="future_image"][role="note"]',
    );

    expect(unrelatedBlock?.getAttribute("role")).toBe("note");
    expect(unrelatedBlock?.getAttribute("aria-label")).toBeNull();
    expect(unrelatedElement?.getAttribute("role")).toBeNull();
    expect(unrelatedElement?.getAttribute("aria-label")).toBeNull();
    expect(inheritedTypeFallback?.textContent).toBe("Inherited type diagram");
    expect(inheritedMetadataFallback?.textContent).toBe("Inherited metadata");
    expect(screen.queryByRole("img", { name: "Processing status" })).toBeNull();
    expect(screen.queryByRole("img", { name: "Sharpen" })).toBeNull();
    expect(screen.queryByRole("img", { name: "Inherited type diagram" })).toBeNull();
    expect(screen.queryByRole("img", { name: "Inherited metadata diagram" })).toBeNull();
  });
});
