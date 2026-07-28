import { createDocsSlugConfig, createDocsSlugPage } from "../../../lib/package-pages.js";

export default createDocsSlugPage("react-blockkit") as ReturnType<typeof createDocsSlugPage>;
export const getConfig: ReturnType<typeof createDocsSlugConfig> =
  createDocsSlugConfig("react-blockkit");
