import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

function imageBlockData(url: string, name: string): { readonly blocks: readonly unknown[] } {
  return {
    blocks: [
      {
        type: "image",
        alt_text: name,
        block_id: "hero",
        image_url: url,
        title: { type: "plain_text", text: name },
      },
    ],
  };
}

function loadPreview(img: HTMLImageElement, naturalWidth: number, naturalHeight: number): void {
  Object.defineProperty(img, "complete", { configurable: true, value: true });
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: naturalHeight });
  Object.defineProperty(img, "naturalWidth", { configurable: true, value: naturalWidth });
  fireEvent.load(img);
}

function previewImage(name: string): HTMLImageElement {
  const img = screen.getByRole("img", { name });
  expect(img).toBeInstanceOf(HTMLImageElement);
  return img as HTMLImageElement;
}

describe("image preview box", () => {
  it("clears the measured box when the image URL changes before the new file loads", () => {
    const { rerender } = render(
      <BlockKit data={imageBlockData("https://example.com/wide.png", "Wide")} />,
    );
    const first = previewImage("Wide");
    loadPreview(first, 1280, 720);
    expect(first.style.width).toBe("600px");
    expect(first.style.aspectRatio).toBe("600 / 337");

    rerender(<BlockKit data={imageBlockData("https://example.com/square.png", "Square")} />);
    const next = previewImage("Square");
    expect(next.style.width).toBe("");
    expect(next.style.aspectRatio).toBe("");

    loadPreview(next, 400, 400);
    expect(next.style.width).toBe("400px");
    expect(next.style.aspectRatio).toBe("400 / 400");
  });
});
