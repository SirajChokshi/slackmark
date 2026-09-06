// Computed-style dump of a rendered Block Kit subtree, shared by the Builder
// and harness capture tools so both sides record the same properties and a
// mismatch can be read off the JSON instead of guessed from pixels.

// Computed properties recorded for every element of the preview subtree.
export const RECORDED_STYLES = [
  "display",
  "position",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "gap",
  "rowGap",
  "columnGap",
  "gridTemplateColumns",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderTopStyle",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomRightRadius",
  "borderBottomLeftRadius",
  "boxShadow",
  "backgroundColor",
  "backgroundImage",
  "color",
  "fill",
  "stroke",
  "opacity",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "letterSpacing",
  "textAlign",
  "textDecorationLine",
  "textOverflow",
  "whiteSpace",
  "overflowX",
  "overflowY",
  "verticalAlign",
  "cursor",
  "outlineWidth",
  "outlineColor",
  "outlineStyle",
];
const MAX_DOM_NODES = 4000;

export async function dumpDom(page, selector) {
  return page.evaluate(
    ({ selector, props, max }) => {
      const root = document.querySelector(selector);
      if (root === null) {
        return null;
      }
      const rootRect = root.getBoundingClientRect();
      const nodes = [];
      const walk = (element, depth, path) => {
        if (nodes.length >= max) {
          return;
        }
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const computed = {};
        for (const prop of props) {
          computed[prop] = style[prop];
        }
        const before = getComputedStyle(element, "::before");
        const after = getComputedStyle(element, "::after");
        const text = Array.from(element.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? "")
          .join("")
          .trim();
        nodes.push({
          path,
          depth,
          tag: element.tagName.toLowerCase(),
          classes: Array.from(element.classList),
          attrs: Object.fromEntries(
            Array.from(element.attributes)
              .filter((attr) =>
                [
                  "role",
                  "type",
                  "aria-label",
                  "aria-checked",
                  "aria-pressed",
                  "aria-expanded",
                  "aria-disabled",
                  "disabled",
                  "data-qa",
                  "href",
                  "alt",
                  "placeholder",
                  "value",
                ].includes(attr.name),
              )
              .map((attr) => [attr.name, attr.value]),
          ),
          text: text.length > 120 ? `${text.slice(0, 117)}...` : text,
          rect: {
            x: Math.round((rect.x - rootRect.x) * 100) / 100,
            y: Math.round((rect.y - rootRect.y) * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
            height: Math.round(rect.height * 100) / 100,
          },
          computed,
          before:
            before.content === "none" || before.content === ""
              ? undefined
              : {
                  content: before.content,
                  width: before.width,
                  height: before.height,
                  backgroundColor: before.backgroundColor,
                  backgroundImage: before.backgroundImage,
                  borderTopLeftRadius: before.borderTopLeftRadius,
                  margin: `${before.marginTop} ${before.marginRight} ${before.marginBottom} ${before.marginLeft}`,
                  fontFamily: before.fontFamily,
                  fontSize: before.fontSize,
                  color: before.color,
                },
          after:
            after.content === "none" || after.content === ""
              ? undefined
              : {
                  content: after.content,
                  width: after.width,
                  height: after.height,
                  backgroundColor: after.backgroundColor,
                  color: after.color,
                },
        });
        let index = 0;
        for (const child of element.children) {
          walk(child, depth + 1, `${path}/${child.tagName.toLowerCase()}[${String(index)}]`);
          index += 1;
        }
      };
      walk(root, 0, root.tagName.toLowerCase());
      const variables = {};
      const rootStyle = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      for (const sheet of Array.from(document.styleSheets)) {
        let rules;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        for (const rule of Array.from(rules)) {
          if (!("style" in rule) || typeof rule.style?.length !== "number") {
            continue;
          }
          for (let index = 0; index < rule.style.length; index += 1) {
            const name = rule.style.item(index);
            if (
              typeof name === "string" &&
              name.startsWith("--dt_") &&
              variables[name] === undefined
            ) {
              const value = rootStyle.getPropertyValue(name) || bodyStyle.getPropertyValue(name);
              if (value !== "") {
                variables[name] = value.trim();
              }
            }
          }
        }
      }
      return {
        rendererRect: { width: rootRect.width, height: rootRect.height },
        devicePixelRatio: window.devicePixelRatio,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        variables,
        nodes,
      };
    },
    { selector, props: RECORDED_STYLES, max: MAX_DOM_NODES },
  );
}
