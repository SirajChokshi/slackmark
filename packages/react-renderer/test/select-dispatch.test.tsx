import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit } from "../src/index.js";

const option = (label: string, value: string) => ({
  text: { type: "plain_text" as const, text: label },
  value,
});

describe("select and interactive dispatch", () => {
  it.each([
    {
      name: "static_select",
      element: {
        type: "static_select",
        action_id: "single",
        placeholder: { type: "plain_text", text: "Pick one" },
        initial_option: option("Beta", "beta"),
        options: [option("Alpha", "alpha"), option("Beta", "beta")],
      },
      role: "combobox" as const,
      label: "Pick one",
      selected: ["beta"],
      multiple: false,
    },
    {
      name: "multi_static_select",
      element: {
        type: "multi_static_select",
        action_id: "multi",
        placeholder: { type: "plain_text", text: "Pick many" },
        initial_options: [option("Alpha", "alpha"), option("Beta", "beta")],
        options: [option("Alpha", "alpha"), option("Beta", "beta"), option("Gamma", "gamma")],
      },
      role: "listbox" as const,
      label: "Pick many",
      selected: ["alpha", "beta"],
      multiple: true,
    },
    {
      name: "external_select",
      element: {
        type: "external_select",
        action_id: "ext",
        placeholder: { type: "plain_text", text: "External one" },
        initial_option: option("Chosen", "chosen"),
      },
      role: "combobox" as const,
      label: "External one",
      selected: ["chosen"],
      multiple: false,
    },
    {
      name: "multi_external_select",
      element: {
        type: "multi_external_select",
        action_id: "mext",
        placeholder: { type: "plain_text", text: "External many" },
        initial_options: [option("A", "a"), option("B", "b")],
      },
      role: "listbox" as const,
      label: "External many",
      selected: ["a", "b"],
      multiple: true,
    },
    {
      name: "users_select",
      element: {
        type: "users_select",
        action_id: "user",
        placeholder: { type: "plain_text", text: "A person" },
        initial_user: "U123",
      },
      role: "combobox" as const,
      label: "A person",
      selected: ["U123"],
      multiple: false,
    },
    {
      name: "multi_users_select",
      element: {
        type: "multi_users_select",
        action_id: "users",
        placeholder: { type: "plain_text", text: "People" },
        initial_users: ["U1", "U2"],
      },
      role: "listbox" as const,
      label: "People",
      selected: ["U1", "U2"],
      multiple: true,
    },
    {
      name: "channels_select",
      element: {
        type: "channels_select",
        action_id: "channel",
        placeholder: { type: "plain_text", text: "A channel" },
        initial_channel: "C123",
      },
      role: "combobox" as const,
      label: "A channel",
      selected: ["C123"],
      multiple: false,
    },
    {
      name: "multi_channels_select",
      element: {
        type: "multi_channels_select",
        action_id: "channels",
        placeholder: { type: "plain_text", text: "Channels" },
        initial_channels: ["C1", "C2"],
      },
      role: "listbox" as const,
      label: "Channels",
      selected: ["C1", "C2"],
      multiple: true,
    },
    {
      name: "conversations_select",
      element: {
        type: "conversations_select",
        action_id: "convo",
        placeholder: { type: "plain_text", text: "A conversation" },
        initial_conversation: "D123",
      },
      role: "combobox" as const,
      label: "A conversation",
      selected: ["D123"],
      multiple: false,
    },
    {
      name: "multi_conversations_select",
      element: {
        type: "multi_conversations_select",
        action_id: "convos",
        placeholder: { type: "plain_text", text: "Conversations" },
        initial_conversations: ["D1", "D2"],
      },
      role: "listbox" as const,
      label: "Conversations",
      selected: ["D1", "D2"],
      multiple: true,
    },
  ])("keeps $name initial values and multi flag", (testCase) => {
    render(
      <BlockKit
        data={{
          blocks: [{ type: "actions", elements: [testCase.element] }],
        }}
      />,
    );
    const control = screen.getByRole<HTMLSelectElement>(testCase.role, { name: testCase.label });
    expect(control.multiple).toBe(testCase.multiple);
    expect(Array.from(control.selectedOptions, (entry) => entry.value)).toEqual(testCase.selected);
  });

  it("renders actions image elements instead of unhandled fallback", () => {
    render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                {
                  type: "image",
                  image_url: "https://example.test/action.png",
                  alt_text: "Action shot",
                },
              ],
            },
          ],
        }}
      />,
    );
    const image = screen.getByRole("img", { name: "Action shot" });
    expect(image.tagName).toBe("IMG");
    expect(image.getAttribute("src")).toBe("https://example.test/action.png");
    expect(document.querySelector("[data-unhandled-element]")).toBeNull();
  });

  it("falls back for unknown types including multi_ prefix junk", () => {
    const { container } = render(
      <BlockKit
        data={{
          blocks: [
            {
              type: "actions",
              elements: [
                { type: "future_widget", action_id: "x" },
                { type: "multi_fake_select", action_id: "y", initial_users: ["U1"] },
              ],
            },
          ],
        }}
      />,
    );
    expect(container.querySelector('[data-unhandled-element="future_widget"]')).toBeTruthy();
    expect(container.querySelector('[data-unhandled-element="multi_fake_select"]')).toBeTruthy();
    expect(container.querySelector("select")).toBeNull();
  });
});
