import { MermaidXyChartParser } from "../../src/mermaid/mermaid-xychart-parser.js";

const parser = new MermaidXyChartParser();
const result = parser.parse(`xychart-beta
x-axis 9007199254740991 --> 9007199254740994
bar [1, 2, 3, 4]
`);

if (result.ok) {
  throw new Error("unsafe integer range unexpectedly parsed");
}
