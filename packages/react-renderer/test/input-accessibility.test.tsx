import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlockKit, type BlockKitData } from "../src/index.js";

describe("input block accessibility", () => {
  it("uses each visible input label as the control's accessible name", () => {
    const data: BlockKitData = [
      {
        type: "input",
        label: { type: "plain_text", text: "Project name" },
        element: {
          type: "plain_text_input",
          action_id: "project_name",
        },
      },
      {
        type: "input",
        label: { type: "plain_text", text: "Visibility" },
        element: {
          type: "static_select",
          action_id: "visibility",
          placeholder: { type: "plain_text", text: "Choose visibility" },
          options: [
            {
              text: { type: "plain_text", text: "Public" },
              value: "public",
            },
          ],
        },
      },
      {
        type: "input",
        label: { type: "plain_text", text: "Delivery channels" },
        element: {
          type: "checkboxes",
          action_id: "delivery_channels",
          options: [
            {
              text: { type: "plain_text", text: "Email" },
              value: "email",
            },
          ],
        },
      },
    ];

    render(<BlockKit data={data} surface="modal" />);

    expect(screen.getByRole("textbox", { name: "Project name" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Visibility" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Delivery channels" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Email" })).toBeTruthy();
  });
});
