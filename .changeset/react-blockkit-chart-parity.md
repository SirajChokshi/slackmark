---
"react-blockkit": patch
---

Match the Block Kit Builder's chart drawing. Line and area curves use Slack's spline (length-weighted tension-0.5 controls, flattened at peaks and troughs, collapsed at the ends) with four-decimal coordinates; area fills are painted below every stroke and layered by peak so taller areas sit behind; line and area plots end where the last category label still clears the edge (measured with the body font), with gridlines ending at the same point; gridlines snap like the Builder and the baseline carries the axis line's second stroke; tick text renders with `text-rendering: optimizeLegibility` and Lato-first; the y-axis title is a rotated horizontal box; and chart text is `#f8f8f8` in the dark theme.
