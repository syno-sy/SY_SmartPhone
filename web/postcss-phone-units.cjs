// Converts raw `px` lengths in the app's own CSS (web/src) into `--lpx` units so the phone
// can be laid out at its real on-screen size instead of being transform-scaled.
// `12px` -> `calc(12 * var(--lpx))`. Media queries, 0px and third-party CSS are left alone.
const path = require('path');

const SRC = path.resolve(__dirname, 'src') + path.sep;
const PX = /(^|[^\w.-])(-?\d*\.?\d+)px\b/g;

module.exports = () => ({
  postcssPlugin: 'postcss-phone-units',
  Declaration(decl) {
    const file = decl.source && decl.source.input && decl.source.input.file;
    if (!file || !path.resolve(file).startsWith(SRC)) return;
    if (!decl.value.includes('px')) return;
    decl.value = decl.value.replace(PX, (m, pre, num) =>
      Number(num) === 0 ? `${pre}0` : `${pre}calc(${num} * var(--lpx))`
    );
  },
});
module.exports.postcss = true;
