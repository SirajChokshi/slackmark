import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlockKit } from "../src/index.js";

const image = {
  type: "image" as const,
  image_url: "https://example.test/beagle.png",
  alt_text: "beagle",
  title: { type: "plain_text" as const, text: "Beagle" },
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("image block hover chrome", () => {
  it("reveals the toolbar on hover, opens the image and offers Copy link / Hide image", () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<BlockKit data={{ blocks: [image] }} />);
    const img = screen.getByRole("img", { name: "beagle" });
    const actions = document.querySelector("[data-image-actions]") as HTMLElement;
    const open = screen.getByRole("link", { name: "Open in new window" });
    expect(open.getAttribute("href")).toBe("https://example.test/beagle.png");
    expect(open.getAttribute("target")).toBe("_blank");
    // Hidden from the tab order until the toolbar shows.
    expect(open.getAttribute("tabindex")).toBe("-1");

    fireEvent.mouseEnter(actions.parentElement as HTMLElement);
    expect(open.getAttribute("tabindex")).toBeNull();

    const more = screen.getByRole("button", { name: "More actions" });
    fireEvent.click(more);
    const menu = screen.getByRole("menu", { name: "More actions" });
    expect(
      Array.from(menu.querySelectorAll("[role='menuitem']"), (item) => item.textContent),
    ).toEqual(["Copy link", "Hide image"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy link" }));
    expect(writeText).toHaveBeenCalledWith("https://example.test/beagle.png");
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(more);
    fireEvent.click(screen.getByRole("menuitem", { name: "Hide image" }));
    expect(screen.queryByRole("img", { name: "beagle" })).toBeNull();
    expect(img.isConnected).toBe(false);
    // The caption's caret brings it back.
    fireEvent.click(screen.getByRole("button", { name: "Show image" }));
    expect(screen.getByRole("img", { name: "beagle" })).toBeTruthy();
  });

  it("shows the alt text as a tooltip after Slack's hover delay", () => {
    vi.useFakeTimers();
    render(<BlockKit data={{ blocks: [image] }} />);
    const host = (document.querySelector("[data-image-actions]") as HTMLElement).parentElement!;
    fireEvent.mouseEnter(host);
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByRole("tooltip").textContent).toBe("beagle");
    fireEvent.mouseLeave(host);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
