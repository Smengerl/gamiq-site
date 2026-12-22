import { readFileSync } from "node:fs";
// Languages come from the files in src/_data/i18n/: one folder per language, named by meta.lang (#472, section 4).
export default function (eleventyConfig) {
  // Prices (src/_data/prices.json): `n | price(mains, lang)` is the total of n displays after the discount, `v | euro(lang)` formats an amount.
  const prices = JSON.parse(readFileSync(new URL("./src/_data/prices.json", import.meta.url), "utf8"));
  const euro = (v, lang) => new Intl.NumberFormat(lang, { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(v);
  eleventyConfig.addFilter("euro", euro);
  eleventyConfig.addFilter("price", (n, mains, lang) => euro(n * (prices.unit + (mains ? prices.mains : 0)) - prices.discount[n], lang));
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "src/css": "css" });
  eleventyConfig.addPassthroughCopy({ "src/js": "js" });
  eleventyConfig.addPassthroughCopy({ "src/drawing": "drawing" });
  eleventyConfig.addPassthroughCopy({ "src/model": "model" });
  eleventyConfig.addPassthroughCopy({ "src/preview": "preview" });
  eleventyConfig.addPassthroughCopy({ "src/favicon.svg": "favicon.svg" });
  return { dir: { input: "src", includes: "_includes", data: "_data", output: "_site" } };
}
