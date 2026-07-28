import { createDocsIndexPage, getStaticConfig } from "../../lib/package-pages.js";

export default createDocsIndexPage("react-blockkit") as ReturnType<typeof createDocsIndexPage>;
export { getStaticConfig as getConfig };
