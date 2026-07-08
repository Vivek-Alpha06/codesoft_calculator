/**
 * parser.js
 * A self-contained mathematical expression evaluator.
 *
 * Pipeline:  tokenize()  ->  toRPN() (shunting-yard)  ->  evalRPN()
 *
 * Supports:
 *   - binary operators: + - * / (also × ÷) with correct precedence & associativity
 *   - modulo (mod / %), power (^ with right-associativity)
 *   - unary plus/minus, postfix factorial (!) and percent (%)
 *   - grouping with ( )
 *   - functions: sin cos tan asin acos atan sinh cosh tanh
 *                log ln log2 sqrt cbrt abs exp fact round floor ceil sign
 *   - constants: pi (π), e, tau, phi
 *   - implicit multiplication: 2(3), 2π, (1+2)(3+4), 2sin(0)
 *
 * The evaluator is angle-mode aware (degrees vs radians) for trig functions.
 * It never throws to the UI directly — errors are thrown as CalcError and are
 * meant to be caught and turned into friendly display text by the caller.
 */
(function (global) {
  'use strict';

  class CalcError extends Error {
    constructor(message) {
      super(message);
      this.name = 'CalcError';
    }
  }

  // ---- Constants -----------------------------------------------------------
  const CONSTANTS = {
    pi: Math.PI,
    'π': Math.PI,
    e: Math.E,
    tau: Math.PI * 2,
    phi: (1 + Math.sqrt(5)) / 2,
  };

  // ---- Factorial (supports integers, uses gamma for the rest) --------------
  function gamma(n) {
    // Lanczos approximation
    const g = 7;
    const c = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (n < 0.5) return Math.PI / (Math.sin(Math.PI * n) * gamma(1 - n));
    n -= 1;
    let x = c[0];
    for (let i = 1; i < g + 2; i++) x += c[i] / (n + i);
    const t = n + g + 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, n + 0.5) * Math.exp(-t) * x;
  }

  function factorial(n) {
    if (n < 0) {
      if (Number.isInteger(n)) throw new CalcError('factorial of negative');
      return gamma(n + 1);
    }
    if (Number.isInteger(n)) {
      if (n > 170) return Infinity; // beyond double range
      let r = 1;
      for (let i = 2; i <= n; i++) r *= i;
      return r;
    }
    return gamma(n + 1);
  }

  // ---- Function table ------------------------------------------------------
  // Angle-aware trig is resolved at eval time using the `deg` flag.
  const FUNCTIONS = {
    sin: (x, deg) => Math.sin(deg ? toRad(x) : x),
    cos: (x, deg) => Math.cos(deg ? toRad(x) : x),
    tan: (x, deg) => Math.tan(deg ? toRad(x) : x),
    asin: (x, deg) => (deg ? toDeg(Math.asin(x)) : Math.asin(x)),
    acos: (x, deg) => (deg ? toDeg(Math.acos(x)) : Math.acos(x)),
    atan: (x, deg) => (deg ? toDeg(Math.atan(x)) : Math.atan(x)),
    sinh: (x) => Math.sinh(x),
    cosh: (x) => Math.cosh(x),
    tanh: (x) => Math.tanh(x),
    asinh: (x) => Math.asinh(x),
    acosh: (x) => Math.acosh(x),
    atanh: (x) => Math.atanh(x),
    log: (x) => Math.log10(x),
    log2: (x) => Math.log2(x),
    ln: (x) => Math.log(x),
    sqrt: (x) => {
      if (x < 0) throw new CalcError('sqrt of negative');
      return Math.sqrt(x);
    },
    cbrt: (x) => Math.cbrt(x),
    abs: (x) => Math.abs(x),
    exp: (x) => Math.exp(x),
    fact: (x) => factorial(x),
    round: (x) => Math.round(x),
    floor: (x) => Math.floor(x),
    ceil: (x) => Math.ceil(x),
    sign: (x) => Math.sign(x),
  };

  function toRad(x) { return (x * Math.PI) / 180; }
  function toDeg(x) { return (x * 180) / Math.PI; }

  // ---- Operators -----------------------------------------------------------
  // prec: precedence, right: right-associative, fn: (a,b) => result
  const OPERATORS = {
    '+': { prec: 2, right: false, fn: (a, b) => a + b },
    '-': { prec: 2, right: false, fn: (a, b) => a - b },
    '*': { prec: 3, right: false, fn: (a, b) => a * b },
    '/': {
      prec: 3, right: false,
      fn: (a, b) => {
        if (b === 0) throw new CalcError('Cannot divide by zero');
        return a / b;
      },
    },
    mod: {
      prec: 3, right: false,
      fn: (a, b) => {
        if (b === 0) throw new CalcError('Cannot divide by zero');
        return a % b;
      },
    },
    '^': { prec: 5, right: true, fn: (a, b) => Math.pow(a, b) },
    // internal unary marker (negation); high precedence, right-assoc
    'u-': { prec: 6, right: true, unary: true, fn: (a) => -a },
    'u+': { prec: 6, right: true, unary: true, fn: (a) => a },
  };

  // ---- Tokenizer -----------------------------------------------------------
  function tokenize(input) {
    const tokens = [];
    // Normalise display glyphs to internal symbols.
    const s = input
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√/g, 'sqrt')
      .replace(/∙|·/g, '*');

    let i = 0;
    const len = s.length;

    while (i < len) {
      const ch = s[i];

      if (ch === ' ' || ch === '\t') { i++; continue; }

      // Numbers (integers, decimals, scientific notation like 1.2e-3)
      if (/[0-9.]/.test(ch)) {
        let num = '';
        while (i < len && /[0-9.]/.test(s[i])) num += s[i++];
        // scientific notation
        if (i < len && (s[i] === 'e' || s[i] === 'E') &&
            /[0-9+\-]/.test(s[i + 1] || '')) {
          num += s[i++];
          if (s[i] === '+' || s[i] === '-') num += s[i++];
          while (i < len && /[0-9]/.test(s[i])) num += s[i++];
        }
        if ((num.match(/\./g) || []).length > 1) {
          throw new CalcError('Malformed number');
        }
        tokens.push({ type: 'num', value: parseFloat(num) });
        continue;
      }

      // Identifiers: functions and constants
      if (/[a-zA-Z]/.test(ch)) {
        let name = '';
        while (i < len && /[a-zA-Z0-9]/.test(s[i])) name += s[i++];
        const lname = name.toLowerCase();
        if (lname === 'mod') {
          tokens.push({ type: 'op', value: 'mod' });
        } else if (Object.prototype.hasOwnProperty.call(FUNCTIONS, lname)) {
          tokens.push({ type: 'func', value: lname });
        } else if (Object.prototype.hasOwnProperty.call(CONSTANTS, lname)) {
          tokens.push({ type: 'num', value: CONSTANTS[lname] });
        } else {
          throw new CalcError('Unknown symbol: ' + name);
        }
        continue;
      }

      // Parentheses
      if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
      if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }

      // Factorial (postfix)
      if (ch === '!') { tokens.push({ type: 'fact' }); i++; continue; }

      // Percent (postfix, resolved contextually)
      if (ch === '%') { tokens.push({ type: 'percent' }); i++; continue; }

      // Operators
      if ('+-*/^'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }

      throw new CalcError('Unexpected character: ' + ch);
    }

    return tokens;
  }

  // ---- Shunting-yard: infix tokens -> Reverse Polish Notation --------------
  function toRPN(tokens) {
    const output = [];
    const ops = [];
    let prev = null; // previous meaningful token, for unary detection

    const isValueEnd = (t) =>
      t && (t.type === 'num' || t.type === 'rparen' ||
            t.type === 'fact' || t.type === 'percent' || t.type === 'const');

    for (let idx = 0; idx < tokens.length; idx++) {
      const tok = tokens[idx];

      switch (tok.type) {
        case 'num': {
          // implicit multiplication: <value> <num>  (rare) handled before value
          if (isValueEnd(prev)) insertImplicitMul(output, ops);
          output.push(tok);
          break;
        }
        case 'func': {
          if (isValueEnd(prev)) insertImplicitMul(output, ops);
          ops.push(tok);
          break;
        }
        case 'percent': {
          // treat as postfix operator: x% => x/100
          output.push({ type: 'op', value: 'u%' });
          break;
        }
        case 'fact': {
          output.push({ type: 'op', value: 'u!' });
          break;
        }
        case 'op': {
          let value = tok.value;
          // Detect unary +/-
          const unary =
            (value === '-' || value === '+') &&
            (prev === null || prev.type === 'op' || prev.type === 'lparen');
          if (unary) value = value === '-' ? 'u-' : 'u+';

          const o1 = OPERATORS[value];
          while (ops.length) {
            const top = ops[ops.length - 1];
            if (top.type === 'func') { output.push(ops.pop()); continue; }
            if (top.type !== 'op') break;
            const o2 = OPERATORS[top.value];
            if (!o2) break;
            if (
              (!o1.right && o1.prec <= o2.prec) ||
              (o1.right && o1.prec < o2.prec)
            ) {
              output.push(ops.pop());
            } else break;
          }
          ops.push({ type: 'op', value });
          break;
        }
        case 'lparen': {
          if (isValueEnd(prev)) insertImplicitMul(output, ops);
          ops.push(tok);
          break;
        }
        case 'rparen': {
          let found = false;
          while (ops.length) {
            const top = ops[ops.length - 1];
            if (top.type === 'lparen') { found = true; break; }
            output.push(ops.pop());
          }
          if (!found) throw new CalcError('Mismatched parentheses');
          ops.pop(); // discard the lparen
          // if a function is on top, pop it into the output
          if (ops.length && ops[ops.length - 1].type === 'func') {
            output.push(ops.pop());
          }
          break;
        }
        default:
          throw new CalcError('Unexpected token');
      }
      prev = tok;
    }

    while (ops.length) {
      const top = ops.pop();
      if (top.type === 'lparen') throw new CalcError('Mismatched parentheses');
      output.push(top);
    }
    return output;
  }

  // Push a multiplication operator honouring precedence when doing implicit mul.
  function insertImplicitMul(output, ops) {
    const o1 = OPERATORS['*'];
    while (ops.length) {
      const top = ops[ops.length - 1];
      if (top.type === 'func') { output.push(ops.pop()); continue; }
      if (top.type !== 'op') break;
      const o2 = OPERATORS[top.value];
      if (!o2) break;
      if (!o1.right && o1.prec <= o2.prec) output.push(ops.pop());
      else break;
    }
    ops.push({ type: 'op', value: '*' });
  }

  // ---- RPN evaluation ------------------------------------------------------
  function evalRPN(rpn, deg) {
    const stack = [];
    for (const tok of rpn) {
      if (tok.type === 'num') {
        stack.push(tok.value);
      } else if (tok.type === 'func') {
        if (!stack.length) throw new CalcError('Syntax error');
        const a = stack.pop();
        stack.push(FUNCTIONS[tok.value](a, deg));
      } else if (tok.type === 'op') {
        if (tok.value === 'u!') {
          const a = stack.pop();
          stack.push(factorial(a));
        } else if (tok.value === 'u%') {
          const a = stack.pop();
          stack.push(a / 100);
        } else if (OPERATORS[tok.value] && OPERATORS[tok.value].unary) {
          const a = stack.pop();
          if (a === undefined) throw new CalcError('Syntax error');
          stack.push(OPERATORS[tok.value].fn(a));
        } else {
          const b = stack.pop();
          const a = stack.pop();
          if (a === undefined || b === undefined) {
            throw new CalcError('Syntax error');
          }
          stack.push(OPERATORS[tok.value].fn(a, b));
        }
      }
    }
    if (stack.length !== 1) throw new CalcError('Syntax error');
    return stack[0];
  }

  /**
   * Evaluate an infix expression string.
   * @param {string} expr
   * @param {{deg?: boolean}} [opts]  deg=true => trig uses degrees
   * @returns {number}
   */
  function evaluate(expr, opts) {
    opts = opts || {};
    if (!expr || !String(expr).trim()) throw new CalcError('Empty expression');
    const tokens = tokenize(String(expr));
    const rpn = toRPN(tokens);
    const result = evalRPN(rpn, !!opts.deg);
    if (Number.isNaN(result)) throw new CalcError('Result is not a number');
    return result;
  }

  global.Parser = { evaluate, CalcError, factorial, FUNCTIONS, CONSTANTS };
})(window);
