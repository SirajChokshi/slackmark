import { Playground } from "../../components/playground.js";
import { getStaticConfig, makePlayground } from "../../lib/package-pages.js";

export default makePlayground("react-blockkit", Playground) as ReturnType<typeof makePlayground>;
export { getStaticConfig as getConfig };
