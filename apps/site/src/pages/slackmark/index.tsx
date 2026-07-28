import { MarkdownPlayground } from "../../components/markdown-playground.js";
import { getStaticConfig, makePlayground } from "../../lib/package-pages.js";

export default makePlayground("slackmark", MarkdownPlayground) as ReturnType<typeof makePlayground>;
export { getStaticConfig as getConfig };
