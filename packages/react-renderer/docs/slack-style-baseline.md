# Slack Builder style baseline

Observed July 20, 2026 in the authenticated
[Block Kit Builder](https://app.slack.com/block-kit-builder/) desktop message
preview. The fixture contained sections, section image accessories, dividers,
mrkdwn, and action buttons.

These are measurements, not estimates.

## Message content

| Target | Light | Dark |
| --- | --- | --- |
| Body font | `Slack-Lato, Slack-Fractions, appleLogo, sans-serif` | same |
| Body size / weight | `15px` / `400` | same |
| Body line height | `22.0002px` | same |
| Body color | `rgb(29, 28, 29)` | `rgb(209, 210, 211)` |
| Renderer width in Builder fixture | `580px` | `580px` |

The renderer root itself is transparent inside Slack's message preview card.

## Block geometry

| Target | Computed values |
| --- | --- |
| Section | `display:flex`; `margin: 0 0 4px`; no padding or border |
| Divider | `height:1px`; `border-bottom:1px solid`; `margin:4px 0 8px` |
| Actions | `display:flex`; `margin:0 0 8px`; no padding |
| Section accessory wrapper | `margin:0 0 4px 8px`; width `92px` |
| Section image | `88px × 88px`; radius `8px`; internal inline margin `4px` |

## Outline button

| Property | Light | Dark |
| --- | --- | --- |
| Height | `28px` | `28px` |
| Font | `13px`, weight `700` | same |
| Padding | `0 8px 1px` | same |
| Radius | `4px` | `4px` |
| Background | `rgb(255, 255, 255)` | `rgb(26, 29, 33)` |
| Foreground | `rgb(29, 28, 29)` | `rgb(248, 248, 248)` |
| Border | `rgba(94, 93, 96, 0.45)` | `rgba(121, 124, 129, 0.5)` |

## Builder design tokens

Relevant computed CSS custom properties:

| Token | Light | Dark |
| --- | --- | --- |
| `--dt_color-content-pry` | `#1d1c1d` | `#f8f8f8` |
| `--dt_color-content-sec` | `#454447` | `#b9babd` |
| `--dt_color-content-hgl-1` | `#1264a3` | `#2ba5ce` |
| `--dt_color-ctr-pry` | `#fff` | `#212428` |
| `--dt_color-ctr-sec` | `#f8f8f8` | `#212428` |
| `--dt_color-otl-sec` | `#5e5d6073` | `#797c8180` |
| `--dt_static_radius-xlarge` | `12px` | `12px` |
| `--dt_static_type-size-caption` | `13px` | `13px` |
| `--dt_static_type-weight-bold` | `700` | `700` |

## DOM landmarks

The Builder's preview structure at this point was:

```text
.p-bkb_preview__message
  .p-bkb_preview__app_icon
  .p-bkb_preview__content
    .p-bkb_preview__app
    .p-block_kit_renderer
      .p-block_kit_renderer__block_wrapper
        .p-section_block | .p-divider_block | .p-actions_block
```

Slack's generated class names are observation landmarks only. The package uses
semantic StyleX tokens and does not copy those names.

## Next harvest slices

The baseline does not establish pixel parity for every permutation. Continue
with isolated fixtures for text styles, all interactive elements, rich text,
tables, charts, cards/carousels, containers, agent blocks, modal/Home chrome,
and every interaction state. Follow the repository
`block-kit-style-harvest` skill for each slice.
