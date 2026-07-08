/**
 * format.js
 * Number formatting for the display: thousands separators, overflow handling,
 * scientific fallback for very large / very small magnitudes, and the
 * programmer-mode base conversions + bitwise operations.
 */
(function (global) {
  'use strict';

  const MAX_DIGITS = 14; // significant digits before we switch to exponential

  /**
   * Format a finite number for the main display.
   * @param {number} value
   * @param {{grouping?: boolean}} [opts]
   */
  function formatNumber(value, opts) {
    opts = opts || {};
    if (value === Infinity) return '∞';
    if (value === -Infinity) return '-∞';
    if (Number.isNaN(value)) return 'Error';

    // Very large or very small magnitudes -> exponential notation.
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
      return value.toExponential(8).replace(/\.?0+e/, 'e');
    }

    // Round to a sane number of significant digits to avoid FP noise
    // like 0.1 + 0.2 = 0.30000000000000004.
    let str = trimFloat(value);

    if (opts.grouping !== false) str = addGrouping(str);
    return str;
  }

  /** Round-trip through a fixed significant-digit representation and trim. */
  function trimFloat(value) {
    if (Number.isInteger(value)) return String(value);
    // Use toPrecision to knock out floating point dust, then strip zeros.
    let s = value.toPrecision(MAX_DIGITS);
    if (s.indexOf('e') === -1 && s.indexOf('.') !== -1) {
      s = s.replace(/0+$/, '').replace(/\.$/, '');
    }
    // Guard against toPrecision introducing exponent for mid numbers.
    if (s.indexOf('e') !== -1) return value.toString();
    return s;
  }

  /** Insert thousands separators into the integer part only. */
  function addGrouping(str) {
    const neg = str.startsWith('-');
    if (neg) str = str.slice(1);
    const [intPart, decPart] = str.split('.');
    const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    let out = decPart !== undefined ? grouped + '.' + decPart : grouped;
    return neg ? '-' + out : out;
  }

  // ---- Programmer mode -----------------------------------------------------

  /** Convert a number to a given base string (uppercase, no separators). */
  function toBase(value, base) {
    if (!Number.isFinite(value)) return 'Error';
    const n = Math.trunc(value);
    if (n < 0) {
      // Represent using 64-bit two's complement via BigInt.
      const mask = (1n << 64n) - 1n;
      const big = (BigInt(n) & mask);
      return big.toString(base).toUpperCase();
    }
    return n.toString(base).toUpperCase();
  }

  /** Parse a string in a given base into a JS number. */
  function fromBase(str, base) {
    if (!str) return 0;
    const n = parseInt(str, base);
    return Number.isNaN(n) ? 0 : n;
  }

  const bitwise = {
    and: (a, b) => Number(BigInt(Math.trunc(a)) & BigInt(Math.trunc(b))),
    or: (a, b) => Number(BigInt(Math.trunc(a)) | BigInt(Math.trunc(b))),
    xor: (a, b) => Number(BigInt(Math.trunc(a)) ^ BigInt(Math.trunc(b))),
    not: (a) => Number(~BigInt(Math.trunc(a))),
    lsh: (a, b) => Number(BigInt(Math.trunc(a)) << BigInt(Math.trunc(b))),
    rsh: (a, b) => Number(BigInt(Math.trunc(a)) >> BigInt(Math.trunc(b))),
  };

  global.Format = { formatNumber, addGrouping, toBase, fromBase, bitwise };
})(window);
