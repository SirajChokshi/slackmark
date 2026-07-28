/**
 * The stylesheet is a side-effect-only export; browser bundlers load its CSS
 * through the package export's default condition.
 *
 * The empty export makes this a module while correctly declaring no
 * JavaScript exports.
 */
// oxlint-disable-next-line unicorn(require-module-specifiers) -- CSS has no JavaScript exports.
export {};
