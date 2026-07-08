/**
 * app.js
 * Application controller: state, keypad rendering, input handling, display,
 * modes (standard / scientific / programmer), history, memory, themes,
 * settings, keyboard, sound, and all the premium interaction flourishes
 * (mouse tilt, dragging, fullscreen, boot animation, particles).
 *
 * Depends on: Storage3D, Parser, Format, Sound (loaded before this file).
 */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const state = {
    expr: '',            // expression currently being edited (raw internal form)
    secondary: '',       // small line above the main number
    justEvaluated: false,
    error: false,
    mode: Storage3D.get('mode', 'scientific'),
    angle: Storage3D.get('angle', 'deg'), // 'deg' | 'rad'
    hyp: false,
    memory: Storage3D.get('memory', 0),
    hasMemory: Storage3D.get('hasMemory', false),
    base: Storage3D.get('base', 10), // programmer base
    history: Storage3D.get('history', []),
    undoStack: [],
    redoStack: [],
    settings: Object.assign({
      sound: false,
      grouping: true,
      rgb: false,
      float: true,
      tilt: true,
      reduce: false,
      brightness: 100,
      theme: Storage3D.get('theme', 'midnight'),
    }, Storage3D.get('settings', {})),
  };

  // DOM references
  const el = {
    root: document.documentElement,
    calc: $('#calculator'),
    keypad: $('#keypad'),
    main: $('#display-main'),
    secondary: $('#display-secondary'),
    preview: $('#display-preview'),
    chipMode: $('#chip-mode'),
    chipAngle: $('#chip-angle'),
    chipMemory: $('#chip-memory'),
    chipOp: $('#chip-op'),
    chipMute: $('#chip-mute'),
    baseRows: $('#base-rows'),
    baseHex: $('#base-hex'),
    baseDec: $('#base-dec'),
    baseOct: $('#base-oct'),
    baseBin: $('#base-bin'),
    historyPanel: $('#history-panel'),
    historyList: $('#history-list'),
    historyEmpty: $('#history-empty'),
    toast: $('#toast'),
    announce: $('#sr-announce'),
    screen: $('#screen'),
  };

  // ---------------------------------------------------------------------------
  // Keypad layouts.  Each key: { l:label(html), a:action, v:value, c:extraClass,
  //   k:keyHint, span:colspan }
  // ---------------------------------------------------------------------------
  const K = {
    // shorthand builders
    num: (n) => ({ l: n, a: 'digit', v: n, c: 'k-num', k: n }),
    op: (glyph, v, k) => ({ l: glyph, a: 'op', v: v, c: 'k-op', k: k }),
  };

  const LAYOUTS = {
    standard: {
      cols: 4,
      keys: [
        { l: 'MC', a: 'mem', v: 'mc', c: 'k-mem' }, { l: 'MR', a: 'mem', v: 'mr', c: 'k-mem' },
        { l: 'M+', a: 'mem', v: 'm+', c: 'k-mem' }, { l: 'M−', a: 'mem', v: 'm-', c: 'k-mem' },

        { l: '%', a: 'special', v: 'percent', c: 'k-fn' }, { l: '√', a: 'special', v: 'sqrt', c: 'k-fn' },
        { l: 'x²', a: 'special', v: 'sq', c: 'k-fn' }, { l: '¹⁄ₓ', a: 'special', v: 'inv', c: 'k-fn' },

        { l: 'C', a: 'clear', v: 'c', c: 'k-util' }, { l: 'CE', a: 'clear', v: 'ce', c: 'k-util' },
        { l: '⌫', a: 'backspace', c: 'k-util', k: 'Backspace' }, K.op('÷', '÷', '/'),

        K.num('7'), K.num('8'), K.num('9'), K.op('×', '×', '*'),
        K.num('4'), K.num('5'), K.num('6'), K.op('−', '−', '-'),
        K.num('1'), K.num('2'), K.num('3'), K.op('+', '+', '+'),
        { l: '±', a: 'negate', c: 'k-num' }, K.num('0'), { l: '.', a: 'dot', c: 'k-num', k: '.' },
        { l: '=', a: 'equals', c: 'k-eq', k: 'Enter' },
      ],
    },

    scientific: {
      cols: 5,
      keys: [
        { l: 'MC', a: 'mem', v: 'mc', c: 'k-mem' }, { l: 'MR', a: 'mem', v: 'mr', c: 'k-mem' },
        { l: 'MS', a: 'mem', v: 'ms', c: 'k-mem' }, { l: 'M+', a: 'mem', v: 'm+', c: 'k-mem' },
        { l: 'M−', a: 'mem', v: 'm-', c: 'k-mem' },

        { l: 'hyp', a: 'hyp', c: 'k-fn', id: 'k-hyp' }, { l: 'DEG', a: 'angle', c: 'k-fn', id: 'k-angle' },
        { l: 'π', a: 'const', v: 'π', c: 'k-fn' }, { l: 'e', a: 'const', v: 'e', c: 'k-fn' },
        { l: 'rand', a: 'rand', c: 'k-fn' },

        { l: 'sin', a: 'func', v: 'sin', c: 'k-fn', id: 'fn-sin' }, { l: 'cos', a: 'func', v: 'cos', c: 'k-fn', id: 'fn-cos' },
        { l: 'tan', a: 'func', v: 'tan', c: 'k-fn', id: 'fn-tan' }, { l: 'log', a: 'func', v: 'log', c: 'k-fn' },
        { l: 'ln', a: 'func', v: 'ln', c: 'k-fn' },

        { l: 'asin', a: 'func', v: 'asin', c: 'k-fn', id: 'fn-asin' }, { l: 'acos', a: 'func', v: 'acos', c: 'k-fn', id: 'fn-acos' },
        { l: 'atan', a: 'func', v: 'atan', c: 'k-fn', id: 'fn-atan' }, { l: '10ˣ', a: 'special', v: 'ten', c: 'k-fn' },
        { l: 'eˣ', a: 'special', v: 'exp', c: 'k-fn' },

        { l: 'x²', a: 'special', v: 'sq', c: 'k-fn' }, { l: 'x³', a: 'special', v: 'cube', c: 'k-fn' },
        { l: 'xʸ', a: 'op', v: '^', c: 'k-fn', k: '^' }, { l: '√', a: 'special', v: 'sqrt', c: 'k-fn' },
        { l: '¹⁄ₓ', a: 'special', v: 'inv', c: 'k-fn' },

        { l: '(', a: 'paren', v: '(', c: 'k-fn', k: '(' }, { l: ')', a: 'paren', v: ')', c: 'k-fn', k: ')' },
        { l: 'n!', a: 'special', v: 'fact', c: 'k-fn' }, { l: 'mod', a: 'op', v: ' mod ', c: 'k-fn' },
        { l: '%', a: 'special', v: 'percent', c: 'k-fn' },

        K.num('7'), K.num('8'), K.num('9'), K.op('÷', '÷', '/'), { l: 'C', a: 'clear', v: 'c', c: 'k-util' },
        K.num('4'), K.num('5'), K.num('6'), K.op('×', '×', '*'), { l: 'CE', a: 'clear', v: 'ce', c: 'k-util' },
        K.num('1'), K.num('2'), K.num('3'), K.op('−', '−', '-'), { l: '±', a: 'negate', c: 'k-util' },
        K.num('0'), { l: '.', a: 'dot', c: 'k-num', k: '.' }, { l: '⌫', a: 'backspace', c: 'k-util', k: 'Backspace' },
        K.op('+', '+', '+'), { l: '=', a: 'equals', c: 'k-eq', k: 'Enter' },
      ],
    },

    programmer: {
      cols: 5,
      keys: [
        { l: 'AND', a: 'bit', v: ' AND ', c: 'k-fn' }, { l: 'OR', a: 'bit', v: ' OR ', c: 'k-fn' },
        { l: 'XOR', a: 'bit', v: ' XOR ', c: 'k-fn' }, { l: 'NOT', a: 'bit', v: 'NOT ', c: 'k-fn' },
        { l: 'AC', a: 'clear', v: 'c', c: 'k-util' },

        { l: 'LSH', a: 'bit', v: ' LSH ', c: 'k-fn' }, { l: 'RSH', a: 'bit', v: ' RSH ', c: 'k-fn' },
        { l: 'MOD', a: 'bit', v: ' MOD ', c: 'k-fn' }, { l: '(', a: 'paren', v: '(', c: 'k-fn' },
        { l: ')', a: 'paren', v: ')', c: 'k-fn' },

        { l: 'A', a: 'digit', v: 'A', c: 'k-hex' }, { l: 'B', a: 'digit', v: 'B', c: 'k-hex' },
        K.num('7'), K.num('8'), K.num('9'),
        { l: 'C', a: 'digit', v: 'C', c: 'k-hex' }, { l: 'D', a: 'digit', v: 'D', c: 'k-hex' },
        K.num('4'), K.num('5'), K.num('6'),
        { l: 'E', a: 'digit', v: 'E', c: 'k-hex' }, { l: 'F', a: 'digit', v: 'F', c: 'k-hex' },
        K.num('1'), K.num('2'), K.num('3'),

        K.op('÷', '÷', '/'), K.op('×', '×', '*'), K.op('−', '−', '-'), K.op('+', '+', '+'),
        { l: '⌫', a: 'backspace', c: 'k-util', k: 'Backspace' },

        K.num('0'), { l: '=', a: 'equals', c: 'k-eq', span: 4, k: 'Enter' },
      ],
    },
  };

  // ---------------------------------------------------------------------------
  // Keypad rendering
  // ---------------------------------------------------------------------------
  function renderKeypad() {
    const layout = LAYOUTS[state.mode];
    el.keypad.style.setProperty('--cols', layout.cols);
    el.keypad.innerHTML = '';
    const frag = document.createDocumentFragment();

    layout.keys.forEach((key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key ' + (key.c || '');
      btn.innerHTML = '<span class="key-label">' + key.l + '</span>';
      btn.dataset.action = key.a;
      if (key.v !== undefined) btn.dataset.value = key.v;
      if (key.span) btn.style.gridColumn = 'span ' + key.span;
      if (key.id) btn.id = key.id;
      btn.setAttribute('aria-label', ariaFor(key));
      frag.appendChild(btn);
    });

    el.keypad.appendChild(frag);
    updateModeChips();
    applyHexAvailability();
  }

  function ariaFor(key) {
    const map = {
      '÷': 'divide', '×': 'multiply', '−': 'minus', '+': 'plus',
      '±': 'plus minus sign', '⌫': 'backspace', '=': 'equals',
      '√': 'square root', 'x²': 'square', 'x³': 'cube', 'xʸ': 'power',
      '¹⁄ₓ': 'reciprocal', 'n!': 'factorial', 'π': 'pi',
      '10ˣ': 'ten to the power', 'eˣ': 'e to the power',
    };
    return map[key.l] || (typeof key.l === 'string' ? key.l.replace(/<[^>]+>/g, '') : '');
  }

  // ---------------------------------------------------------------------------
  // Input handling
  // ---------------------------------------------------------------------------
  function handleAction(action, value, sourceBtn) {
    if (state.error && !['clear', 'backspace'].includes(action)) {
      resetError();
    }
    pushUndo();

    switch (action) {
      case 'digit': insertDigit(value); break;
      case 'dot': insertDot(); break;
      case 'op': insertOperator(value); break;
      case 'bit': insertRaw(value); break;
      case 'paren': insertParen(value); break;
      case 'const': insertValueToken(value); break;
      case 'func': insertFunction(value); break;
      case 'special': insertSpecial(value); break;
      case 'rand': insertRandom(); break;
      case 'negate': negate(); break;
      case 'percent': insertSpecial('percent'); break;
      case 'equals': evaluateExpression(); break;
      case 'clear': value === 'ce' ? clearEntry() : clearAll(); break;
      case 'backspace': backspace(); break;
      case 'mem': memoryAction(value); break;
      case 'hyp': toggleHyp(); break;
      case 'angle': toggleAngle(); break;
      default: break;
    }

    // Sound feedback per action.
    if (action === 'equals') Sound.play('equals');
    else if (action === 'hyp' || action === 'angle') Sound.play('toggle');
    else if (!state.error) Sound.play('click');

    render();
  }

  function startFreshIfNeeded() {
    if (state.justEvaluated) {
      state.expr = '';
      state.secondary = '';
      state.justEvaluated = false;
    }
  }

  function insertDigit(d) {
    startFreshIfNeeded();
    // Replace a lone leading zero (e.g. right after a base switch) so the
    // entry reads "2" instead of "02".
    if (state.expr === '0') state.expr = '';
    state.expr += d;
  }

  function insertDot() {
    startFreshIfNeeded();
    // Prevent two dots in the current number token.
    const tail = state.expr.split(/[^0-9.]/).pop();
    if (tail.indexOf('.') !== -1) return;
    if (state.expr === '' || /[^0-9.]$/.test(state.expr)) state.expr += '0';
    state.expr += '.';
  }

  function insertOperator(op) {
    // After evaluation, continue operating on the result.
    if (state.justEvaluated) {
      state.expr = lastResultRaw();
      state.justEvaluated = false;
      state.secondary = '';
    }
    if (state.expr === '') {
      if (op === '−') state.expr = '−'; // allow leading negative
      return;
    }
    // Replace a trailing operator instead of stacking them.
    state.expr = state.expr.replace(/\s*(mod|[+\-−×÷^*/])\s*$/, '');
    state.expr += op;
  }

  function insertRaw(v) {
    startFreshIfNeeded();
    state.expr += v;
  }

  function insertParen(p) {
    startFreshIfNeeded();
    state.expr += p;
  }

  function insertValueToken(v) {
    startFreshIfNeeded();
    // implicit * between a value and a constant like 2π
    if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
    state.expr += v;
  }

  function insertFunction(fn) {
    startFreshIfNeeded();
    let name = fn;
    if (state.hyp) {
      const hmap = { sin: 'sinh', cos: 'cosh', tan: 'tanh', asin: 'asinh', acos: 'acosh', atan: 'atanh' };
      if (hmap[fn]) name = hmap[fn];
    }
    if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
    state.expr += name + '(';
  }

  function insertSpecial(kind) {
    startFreshIfNeeded();
    const endsWithValue = /[0-9)eπ!]$/.test(state.expr);
    switch (kind) {
      case 'sqrt':
        if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
        state.expr += '√('; break;
      case 'sq': if (endsWithValue) state.expr += '^2'; break;
      case 'cube': if (endsWithValue) state.expr += '^3'; break;
      case 'inv': if (endsWithValue) state.expr += '^(-1)'; break;
      case 'ten': state.expr += '10^'; break;
      case 'exp': state.expr += 'e^'; break;
      case 'fact': if (endsWithValue) state.expr += '!'; break;
      case 'percent': if (endsWithValue) state.expr += '%'; break;
      default: break;
    }
  }

  function insertRandom() {
    startFreshIfNeeded();
    const r = Math.random().toFixed(6);
    if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
    state.expr += r;
  }

  function negate() {
    if (state.mode === 'programmer') {
      // toggle sign of whole value
      state.expr = state.expr.startsWith('−') ? state.expr.slice(1) : '−' + state.expr;
      return;
    }
    // Wrap the last number token in negation.
    const m = state.expr.match(/(\d*\.?\d+|π|e)$/);
    if (m) {
      const idx = state.expr.length - m[0].length;
      const before = state.expr.slice(0, idx);
      const token = m[0];
      // toggle: if immediately preceded by a lone '−' unary, remove it
      if (/\(-$/.test(before) || before.endsWith('(-')) {
        state.expr = before.replace(/\(-$/, '') + token;
      } else {
        state.expr = before + '(-' + token + ')';
      }
    } else if (state.expr === '') {
      state.expr = '(-';
    }
  }

  function backspace() {
    if (state.justEvaluated) { state.justEvaluated = false; }
    if (state.expr === '') return;
    // Token-aware backspace: remove a whole function / keyword tail.
    const tokens = ['asinh(', 'acosh(', 'atanh(', 'sinh(', 'cosh(', 'tanh(',
      'asin(', 'acos(', 'atan(', 'sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(',
      '√(', ' mod ', ' AND ', ' OR ', ' XOR ', ' LSH ', ' RSH ', ' MOD ', 'NOT ',
      '10^', 'e^', '(-1)', '^(-1)'];
    for (const t of tokens) {
      if (state.expr.endsWith(t)) { state.expr = state.expr.slice(0, -t.length); return; }
    }
    state.expr = state.expr.slice(0, -1);
  }

  function clearEntry() {
    // Remove the trailing number/token only.
    state.expr = state.expr.replace(/(\d*\.?\d+|π|e|[A-F]+)$/, '');
    if (state.expr === '') { state.secondary = ''; }
    state.justEvaluated = false;
  }

  function clearAll() {
    state.expr = '';
    state.secondary = '';
    state.justEvaluated = false;
    resetError();
  }

  // ---------------------------------------------------------------------------
  // Evaluation
  // ---------------------------------------------------------------------------
  function autoClose(expr) {
    const open = (expr.match(/\(/g) || []).length;
    const close = (expr.match(/\)/g) || []).length;
    return expr + ')'.repeat(Math.max(0, open - close));
  }

  function evaluateExpression() {
    if (state.expr.trim() === '') return;

    if (state.mode === 'programmer') return evaluateProgrammer();

    try {
      const raw = autoClose(state.expr);
      const result = Parser.evaluate(raw, { deg: state.angle === 'deg' });
      if (!Number.isFinite(result)) {
        return showError(result === Infinity || result === -Infinity ? 'Overflow' : 'Invalid');
      }
      const pretty = prettify(state.expr);
      state.secondary = pretty + ' =';
      addHistory(pretty, Format.formatNumber(result, { grouping: state.settings.grouping }), result);
      // Store a clean, parseable form so continued calculation stays exact
      // and the display never shows floating-point dust (e.g. 0.30000000004).
      state.expr = Format.formatNumber(result, { grouping: false });
      state.justEvaluated = true;
      state.error = false;
      announce('Result ' + Format.formatNumber(result, { grouping: false }));
    } catch (err) {
      showError(friendlyError(err));
    }
  }

  function friendlyError(err) {
    const msg = (err && err.message) || 'Error';
    if (/divide by zero/i.test(msg)) return 'Cannot divide by 0';
    if (/parenthes/i.test(msg)) return 'Check parentheses';
    if (/not a number|NaN/i.test(msg)) return 'Undefined result';
    if (/sqrt of negative/i.test(msg)) return 'Invalid input';
    if (/Syntax|Malformed|Unexpected|Unknown|Empty/i.test(msg)) return 'Syntax error';
    return 'Error';
  }

  function lastResultRaw() {
    // The raw (ungrouped) numeric string currently shown.
    return state.expr.replace(/,/g, '');
  }

  // ---- Programmer-mode evaluation (BigInt, bitwise-aware) --------------------
  function evaluateProgrammer() {
    try {
      const value = progEval(state.expr, state.base);
      const num = Number(value);
      state.secondary = prettify(state.expr) + ' =';
      const shown = Format.toBase(num, state.base);
      addHistory(prettify(state.expr), shown + ' (' + baseName(state.base) + ')', num);
      state.expr = Format.toBase(num, state.base);
      state.justEvaluated = true;
      updateBaseRows(num);
      announce('Result ' + shown);
    } catch (err) {
      showError('Syntax error');
    }
  }

  const PROG_OPS = {
    'OR': { prec: 1, fn: (a, b) => a | b },
    'XOR': { prec: 2, fn: (a, b) => a ^ b },
    'AND': { prec: 3, fn: (a, b) => a & b },
    'LSH': { prec: 4, fn: (a, b) => a << b },
    'RSH': { prec: 4, fn: (a, b) => a >> b },
    '+': { prec: 5, fn: (a, b) => a + b },
    '−': { prec: 5, fn: (a, b) => a - b },
    '-': { prec: 5, fn: (a, b) => a - b },
    '×': { prec: 6, fn: (a, b) => a * b },
    '*': { prec: 6, fn: (a, b) => a * b },
    '÷': { prec: 6, fn: (a, b) => { if (b === 0n) throw new Error('div0'); return a / b; } },
    'MOD': { prec: 6, fn: (a, b) => { if (b === 0n) throw new Error('div0'); return a % b; } },
  };

  function progEval(expr, base) {
    // Tokenize
    const tokens = [];
    const re = /\s+|AND|OR|XOR|LSH|RSH|MOD|NOT|[()+\-−×÷*/]|[0-9A-Fa-f]+/g;
    let m;
    while ((m = re.exec(expr)) !== null) {
      const t = m[0];
      if (/^\s+$/.test(t)) continue;
      tokens.push(t);
    }
    // Shunting-yard -> RPN (with unary NOT)
    const output = [], ops = [];
    let prev = null;
    for (const t of tokens) {
      if (/^[0-9A-Fa-f]+$/.test(t)) {
        output.push(BigInt(parseInt(t, base) || 0));
      } else if (t === 'NOT') {
        ops.push('uNOT');
      } else if (t === '(') {
        ops.push('(');
      } else if (t === ')') {
        while (ops.length && ops[ops.length - 1] !== '(') applyOp(output, ops.pop());
        ops.pop();
      } else if (PROG_OPS[t]) {
        while (ops.length) {
          const top = ops[ops.length - 1];
          if (top === '(' ) break;
          if (top === 'uNOT') { applyOp(output, ops.pop()); continue; }
          if (PROG_OPS[top] && PROG_OPS[top].prec >= PROG_OPS[t].prec) applyOp(output, ops.pop());
          else break;
        }
        ops.push(t);
      }
      prev = t;
    }
    while (ops.length) applyOp(output, ops.pop());
    if (output.length !== 1) throw new Error('syntax');
    return output[0];
  }

  function applyOp(stack, op) {
    if (op === '(') throw new Error('paren');
    if (op === 'uNOT') { const a = stack.pop(); stack.push(~a); return; }
    const b = stack.pop(), a = stack.pop();
    if (a === undefined || b === undefined) throw new Error('syntax');
    stack.push(PROG_OPS[op].fn(a, b));
  }

  function baseName(b) { return { 16: 'HEX', 10: 'DEC', 8: 'OCT', 2: 'BIN' }[b]; }

  // ---------------------------------------------------------------------------
  // Error display
  // ---------------------------------------------------------------------------
  function showError(message) {
    state.error = true;
    state.justEvaluated = false;
    el.main.textContent = message;
    el.main.classList.add('is-error');
    el.screen.classList.add('shake');
    Sound.play('error');
    announce(message);
    setTimeout(() => el.screen.classList.remove('shake'), 420);
  }

  function resetError() {
    if (!state.error) return;
    state.error = false;
    state.expr = '';
    el.main.classList.remove('is-error');
  }

  // ---------------------------------------------------------------------------
  // Memory
  // ---------------------------------------------------------------------------
  function currentValue() {
    try {
      if (state.mode === 'programmer') return Number(progEval(state.expr || '0', state.base));
      return Parser.evaluate(autoClose(state.expr || '0'), { deg: state.angle === 'deg' });
    } catch (e) { return 0; }
  }

  function memoryAction(kind) {
    switch (kind) {
      case 'mc': state.memory = 0; state.hasMemory = false; break;
      case 'mr':
        if (state.hasMemory) {
          startFreshIfNeeded();
          if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
          state.expr += String(state.memory);
        }
        break;
      case 'ms': state.memory = currentValue(); state.hasMemory = true; break;
      case 'm+': state.memory += currentValue(); state.hasMemory = true; break;
      case 'm-': state.memory -= currentValue(); state.hasMemory = true; break;
    }
    Storage3D.set('memory', state.memory);
    Storage3D.set('hasMemory', state.hasMemory);
    updateMemoryChip();
    toast(kind.toUpperCase() + (state.hasMemory ? ' · ' + Format.formatNumber(state.memory) : ''));
  }

  function updateMemoryChip() {
    el.chipMemory.classList.toggle('is-off', !state.hasMemory);
    el.chipMemory.title = state.hasMemory ? 'Memory: ' + state.memory : 'Memory empty';
  }

  // ---------------------------------------------------------------------------
  // Toggles
  // ---------------------------------------------------------------------------
  function toggleHyp() {
    state.hyp = !state.hyp;
    const hyp = $('#k-hyp');
    if (hyp) hyp.classList.toggle('is-on', state.hyp);
    const map = { 'fn-sin': ['sin', 'sinh'], 'fn-cos': ['cos', 'cosh'], 'fn-tan': ['tan', 'tanh'],
      'fn-asin': ['asin', 'asinh'], 'fn-acos': ['acos', 'acosh'], 'fn-atan': ['atan', 'atanh'] };
    Object.keys(map).forEach((id) => {
      const b = $('#' + id);
      if (b) b.querySelector('.key-label').textContent = state.hyp ? map[id][1] : map[id][0];
    });
  }

  function toggleAngle() {
    state.angle = state.angle === 'deg' ? 'rad' : 'deg';
    Storage3D.set('angle', state.angle);
    updateModeChips();
  }

  function updateModeChips() {
    el.chipMode.textContent = { standard: 'STD', scientific: 'SCI', programmer: 'PRG' }[state.mode];
    el.chipAngle.textContent = state.angle.toUpperCase();
    el.chipAngle.style.display = state.mode === 'scientific' ? '' : 'none';
    const angleBtn = $('#k-angle');
    if (angleBtn) angleBtn.querySelector('.key-label').textContent = state.angle.toUpperCase();
    const seg = $$('#set-angle button');
    seg.forEach((b) => b.classList.toggle('is-active', b.dataset.angle === state.angle));
  }

  // ---------------------------------------------------------------------------
  // Display rendering
  // ---------------------------------------------------------------------------
  function prettify(expr) {
    return expr
      .replace(/\*/g, '×')
      .replace(/(?<![a-z])\//g, '÷')
      .replace(/ mod /gi, ' mod ')
      .replace(/pi/g, 'π')
      .replace(/sqrt/g, '√');
  }

  function render() {
    if (state.error) return;

    const shown = state.expr === '' ? '0' : groupDisplay(prettify(state.expr));
    el.main.textContent = shown;
    el.secondary.textContent = state.secondary;

    // Auto font-size for overflow.
    fitText();

    // Operator indicator chip.
    const opMatch = state.expr.match(/([+\-−×÷^%])\s*$/);
    el.chipOp.textContent = opMatch ? opMatch[1] : '';

    // Live preview.
    updatePreview();

    // Programmer base rows.
    if (state.mode === 'programmer') updateBaseRows(currentValue());
  }

  function groupDisplay(str) {
    if (!state.settings.grouping) return str;
    if (state.mode === 'programmer') return str;
    // Only group when the string is a single plain number (typical after '=').
    if (/^-?\d+(\.\d+)?$/.test(str.replace(/,/g, ''))) {
      return Format.addGrouping(str.replace(/,/g, ''));
    }
    return str;
  }

  function updatePreview() {
    if (state.justEvaluated || state.expr === '' || state.mode === 'programmer') {
      el.preview.textContent = '';
      return;
    }
    try {
      const r = Parser.evaluate(autoClose(state.expr), { deg: state.angle === 'deg' });
      if (Number.isFinite(r)) {
        el.preview.textContent = '= ' + Format.formatNumber(r, { grouping: state.settings.grouping });
      } else {
        el.preview.textContent = '';
      }
    } catch (e) {
      el.preview.textContent = '';
    }
  }

  function fitText() {
    const len = el.main.textContent.length;
    let size = 3.4; // rem
    if (len > 9) size = 3.4 - Math.min(1.9, (len - 9) * 0.16);
    el.main.style.fontSize = Math.max(1.35, size) + 'rem';
  }

  function updateBaseRows(value) {
    const n = Number.isFinite(value) ? value : 0;
    el.baseHex.textContent = Format.toBase(n, 16);
    el.baseDec.textContent = Format.toBase(n, 10);
    el.baseOct.textContent = Format.toBase(n, 8);
    el.baseBin.textContent = groupBinary(Format.toBase(n, 2));
    $$('#base-rows .base-row').forEach((r) =>
      r.classList.toggle('is-active', Number(r.dataset.base) === state.base));
  }

  function groupBinary(bin) {
    return bin.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');
  }

  function applyHexAvailability() {
    if (state.mode !== 'programmer') return;
    $$('.k-hex, .k-num', el.keypad).forEach((btn) => {
      const v = btn.dataset.value;
      let valid = true;
      if (state.base === 2) valid = ['0', '1'].includes(v);
      else if (state.base === 8) valid = /^[0-7]$/.test(v);
      else if (state.base === 10) valid = /^[0-9]$/.test(v);
      else valid = /^[0-9A-F]$/.test(v);
      btn.disabled = !valid;
    });
  }

  // ---------------------------------------------------------------------------
  // History
  // ---------------------------------------------------------------------------
  function addHistory(expr, resultText, resultNum) {
    state.history.unshift({
      expr: expr, result: resultText, value: resultNum,
      ts: Date.now(), pinned: false,
    });
    if (state.history.length > 100) state.history.length = 100;
    Storage3D.set('history', state.history);
    renderHistory();
  }

  let historyFilter = 'all';

  function renderHistory() {
    const list = state.history.filter((h) => historyFilter === 'all' || h.pinned);
    el.historyList.innerHTML = '';
    el.historyEmpty.hidden = list.length !== 0;

    list.forEach((h) => {
      const idx = state.history.indexOf(h);
      const li = document.createElement('li');
      li.className = 'history-item' + (h.pinned ? ' is-pinned' : '');
      li.innerHTML =
        '<button class="hi-main" title="Reuse result">' +
          '<span class="hi-expr">' + escapeHtml(h.expr) + '</span>' +
          '<span class="hi-result">= ' + escapeHtml(h.result) + '</span>' +
          '<span class="hi-time">' + timeAgo(h.ts) + '</span>' +
        '</button>' +
        '<div class="hi-actions">' +
          '<button class="hi-btn hi-pin" title="Pin / favorite">' + (h.pinned ? '★' : '☆') + '</button>' +
          '<button class="hi-btn hi-copy" title="Copy result">⧉</button>' +
          '<button class="hi-btn hi-del" title="Delete">✕</button>' +
        '</div>';

      li.querySelector('.hi-main').addEventListener('click', () => reuseResult(h));
      li.querySelector('.hi-pin').addEventListener('click', (e) => { e.stopPropagation(); togglePin(idx); });
      li.querySelector('.hi-copy').addEventListener('click', (e) => { e.stopPropagation(); copyText(String(h.value)); });
      li.querySelector('.hi-del').addEventListener('click', (e) => { e.stopPropagation(); deleteHistory(idx); });
      el.historyList.appendChild(li);
    });
  }

  function reuseResult(h) {
    startFreshIfNeeded();
    if (/[0-9)eπ]$/.test(state.expr)) state.expr += '×';
    state.expr += String(h.value);
    state.justEvaluated = false;
    render();
    Sound.play('click');
    toast('Inserted ' + h.result);
  }

  function togglePin(idx) {
    state.history[idx].pinned = !state.history[idx].pinned;
    Storage3D.set('history', state.history);
    renderHistory();
  }

  function deleteHistory(idx) {
    state.history.splice(idx, 1);
    Storage3D.set('history', state.history);
    renderHistory();
  }

  function clearHistory() {
    if (!state.history.length) return;
    state.history = [];
    Storage3D.set('history', state.history);
    renderHistory();
    toast('History cleared');
  }

  function exportHistory() {
    const blob = new Blob([JSON.stringify(state.history, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nova-calc-history.json';
    a.click();
    URL.revokeObjectURL(url);
    toast('Exported history');
  }

  function importHistory(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error('bad');
        state.history = data.slice(0, 100);
        Storage3D.set('history', state.history);
        renderHistory();
        toast('Imported ' + state.history.length + ' entries');
      } catch (e) {
        toast('Invalid history file');
      }
    };
    reader.readAsText(file);
  }

  // ---------------------------------------------------------------------------
  // Undo / redo
  // ---------------------------------------------------------------------------
  function snapshot() {
    return { expr: state.expr, secondary: state.secondary, justEvaluated: state.justEvaluated };
  }
  function pushUndo() {
    state.undoStack.push(snapshot());
    if (state.undoStack.length > 100) state.undoStack.shift();
    state.redoStack.length = 0;
  }
  function undo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(snapshot());
    Object.assign(state, state.undoStack.pop());
    resetError();
    render();
  }
  function redo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(snapshot());
    Object.assign(state, state.redoStack.pop());
    render();
  }

  // ---------------------------------------------------------------------------
  // Themes & settings
  // ---------------------------------------------------------------------------
  const THEMES = [
    { id: 'midnight', name: 'Midnight', c: ['#0b0e17', '#00e6a8'] },
    { id: 'dark', name: 'Dark', c: ['#15171c', '#7aa2ff'] },
    { id: 'light', name: 'Light', c: ['#e9edf5', '#3b82f6'] },
    { id: 'cyberpunk', name: 'Cyberpunk', c: ['#12021f', '#ff2e97'] },
    { id: 'glass', name: 'Glass', c: ['#1b2735', '#8ad'] },
    { id: 'neon', name: 'Neon', c: ['#04121a', '#39ff14'] },
    { id: 'classic', name: 'Classic', c: ['#c9c6ba', '#2a2a2a'] },
  ];

  function applyTheme(id) {
    state.settings.theme = id;
    el.root.setAttribute('data-theme', id);
    Storage3D.set('theme', id);
    saveSettings();
    const meta = document.querySelector('meta[name=theme-color]');
    const t = THEMES.find((x) => x.id === id);
    if (meta && t) meta.setAttribute('content', t.c[0]);
    $$('#theme-swatches .swatch').forEach((s) =>
      s.classList.toggle('is-active', s.dataset.theme === id));
  }

  function cycleTheme() {
    const i = THEMES.findIndex((t) => t.id === state.settings.theme);
    applyTheme(THEMES[(i + 1) % THEMES.length].id);
    toast('Theme: ' + THEMES[(i + 1) % THEMES.length].name);
  }

  function buildThemeSwatches() {
    const wrap = $('#theme-swatches');
    wrap.innerHTML = '';
    THEMES.forEach((t) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (t.id === state.settings.theme ? ' is-active' : '');
      b.dataset.theme = t.id;
      b.title = t.name;
      b.style.background = 'linear-gradient(135deg,' + t.c[0] + ' 40%,' + t.c[1] + ')';
      b.setAttribute('aria-label', 'Theme ' + t.name);
      b.addEventListener('click', () => applyTheme(t.id));
      wrap.appendChild(b);
    });
  }

  function saveSettings() { Storage3D.set('settings', state.settings); }

  function applySettings() {
    Sound.setMuted(!state.settings.sound);
    el.chipMute.classList.toggle('is-off', state.settings.sound);
    el.calc.classList.toggle('rgb', state.settings.rgb);
    el.root.classList.toggle('reduce-motion', state.settings.reduce);
    el.screen.style.setProperty('--brightness', state.settings.brightness / 100);

    // reflect into controls
    $('#set-sound').checked = state.settings.sound;
    $('#set-grouping').checked = state.settings.grouping;
    $('#set-rgb').checked = state.settings.rgb;
    $('#set-reduce').checked = state.settings.reduce;
    $('#set-brightness').value = state.settings.brightness;
  }

  // ---------------------------------------------------------------------------
  // Mode switching
  // ---------------------------------------------------------------------------
  function setMode(mode) {
    if (!LAYOUTS[mode]) return;
    state.mode = mode;
    Storage3D.set('mode', mode);
    el.calc.dataset.mode = mode;
    state.hyp = false;
    clearAll();
    renderKeypad();
    $$('.mode-tab').forEach((t) => {
      const active = t.dataset.mode === mode;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', String(active));
    });
    el.baseRows.hidden = mode !== 'programmer';
    el.preview.style.display = mode === 'programmer' ? 'none' : '';
    render();
  }

  // ---------------------------------------------------------------------------
  // Clipboard, toast, misc UI helpers
  // ---------------------------------------------------------------------------
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast('Copied')).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Copied'); } catch (e) {}
    document.body.removeChild(ta);
  }

  async function pasteNumber() {
    try {
      const text = await navigator.clipboard.readText();
      const num = text.trim().replace(/,/g, '');
      if (/^-?\d*\.?\d+$/.test(num)) {
        pushUndo(); startFreshIfNeeded();
        state.expr += num.replace('-', '−');
        render(); toast('Pasted');
      } else toast('Clipboard has no number');
    } catch (e) { toast('Paste unavailable'); }
  }

  let toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1600);
  }

  function announce(msg) { el.announce.textContent = msg; }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function timeAgo(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return new Date(ts).toLocaleDateString();
  }

  // ---------------------------------------------------------------------------
  // Keyboard support
  // ---------------------------------------------------------------------------
  function onKeydown(e) {
    // Ignore when typing in an input/textarea (settings sliders etc.)
    if (e.target.matches('input, textarea')) return;

    const k = e.key;
    const ctrl = e.ctrlKey || e.metaKey;

    if (ctrl && (k === 'z' || k === 'Z')) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (ctrl && (k === 'y' || k === 'Y')) { e.preventDefault(); redo(); return; }
    if (ctrl && (k === 'c' || k === 'C')) { e.preventDefault(); copyText(el.main.textContent.replace(/,/g, '')); return; }
    if (ctrl && (k === 'v' || k === 'V')) { e.preventDefault(); pasteNumber(); return; }

    if (/^[0-9]$/.test(k)) return press('digit', k);
    if (state.mode === 'programmer' && /^[a-fA-F]$/.test(k)) return press('digit', k.toUpperCase());
    if (k === '.') return press('dot');
    if (k === '+') return press('op', '+');
    if (k === '-') return press('op', '−');
    if (k === '*') return press('op', '×');
    if (k === '/') { e.preventDefault(); return press('op', '÷'); }
    if (k === '^') return press('op', '^');
    if (k === '%') return press('special', 'percent');
    if (k === '(') return press('paren', '(');
    if (k === ')') return press('paren', ')');
    if (k === '!') return press('special', 'fact');
    if (k === 'Enter' || k === '=') { e.preventDefault(); return press('equals'); }
    if (k === 'Backspace') { e.preventDefault(); return press('backspace'); }
    if (k === 'Delete') return press('clear', 'ce');
    if (k === 'Escape') return press('clear', 'c');
    if (k === 'h' || k === 'H') return toggleHistory();
    if (k === 't' || k === 'T') return cycleTheme();
    if (k === 'f' || k === 'F') return toggleFullscreen();
    if (k === 'm' || k === 'M') return press('mem', 'm+');
  }

  function press(action, value) {
    // Visually flash the matching button, then perform the action.
    const selector = buttonSelector(action, value);
    const btn = selector ? $(selector, el.keypad) : null;
    if (btn && !btn.disabled) flash(btn);
    handleAction(action, value, btn);
  }

  function buttonSelector(action, value) {
    if (value !== undefined) {
      return '[data-action="' + action + '"][data-value="' + cssEscape(value) + '"]';
    }
    return '[data-action="' + action + '"]';
  }
  function cssEscape(v) { return String(v).replace(/["\\]/g, '\\$&'); }

  function flash(btn) {
    btn.classList.add('is-active-key');
    setTimeout(() => btn.classList.remove('is-active-key'), 130);
  }

  // ---------------------------------------------------------------------------
  // Premium interaction: mouse tilt, drag, ripples, fullscreen
  // ---------------------------------------------------------------------------
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function initTilt() {
    // The calculator body stays completely stable — no floating, no tilt — so it
    // isn't distracting. Only the ambient background parallax follows the mouse
    // (the background itself is unchanged).
    let raf = null;
    document.addEventListener('mousemove', (e) => {
      if (state.settings.reduce || prefersReducedMotion()) return;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        const dx = (e.clientX / window.innerWidth) - 0.5;
        const dy = (e.clientY / window.innerHeight) - 0.5;
        const scene = document.querySelector('.scene');
        scene.style.setProperty('--px', (dx * 18).toFixed(1) + 'px');
        scene.style.setProperty('--py', (dy * 18).toFixed(1) + 'px');
        raf = null;
      });
    });
  }

  function initDrag() {
    const handle = $('#topbar');
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return; // don't drag when hitting controls
      dragging = true; sx = e.clientX; sy = e.clientY;
      const t = el.calc.style.transform;
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(t);
      ox = m ? parseFloat(m[1]) : 0; oy = m ? parseFloat(m[2]) : 0;
      handle.setPointerCapture(e.pointerId);
      el.calc.classList.add('dragging');
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const nx = ox + (e.clientX - sx);
      const ny = oy + (e.clientY - sy);
      el.calc.style.setProperty('--tx', nx + 'px');
      el.calc.style.setProperty('--ty', ny + 'px');
    });
    const end = () => { dragging = false; el.calc.classList.remove('dragging'); };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function initRipples() {
    el.keypad.addEventListener('pointerdown', (e) => {
      const key = e.target.closest('.key');
      if (!key || key.disabled) return;
      const r = document.createElement('span');
      r.className = 'ripple';
      const rect = key.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      r.style.width = r.style.height = size + 'px';
      r.style.left = (e.clientX - rect.left - size / 2) + 'px';
      r.style.top = (e.clientY - rect.top - size / 2) + 'px';
      key.appendChild(r);
      setTimeout(() => r.remove(), 550);
    });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      (document.documentElement.requestFullscreen || function () {}).call(document.documentElement);
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  // ---------------------------------------------------------------------------
  // Background particles (lightweight canvas)
  // ---------------------------------------------------------------------------
  function initParticles() {
    const canvas = $('#particles');
    const ctx = canvas.getContext('2d');
    let w, h, particles = [], raf;
    const COUNT = 46;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    function make() {
      particles = [];
      for (let i = 0; i < COUNT; i++) {
        particles.push({
          x: Math.random() * w, y: Math.random() * h,
          r: Math.random() * 1.8 + 0.4,
          vx: (Math.random() - 0.5) * 0.25,
          vy: (Math.random() - 0.5) * 0.25,
          a: Math.random() * 0.5 + 0.15,
        });
      }
    }
    function tick() {
      if (state.settings.reduce || prefersReducedMotion()) { raf = requestAnimationFrame(tick); return; }
      ctx.clearRect(0, 0, w, h);
      const color = getComputedStyle(el.root).getPropertyValue('--accent').trim() || '#00e6a8';
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0) p.x = w; if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h; if (p.y > h) p.y = 0;
        ctx.beginPath();
        ctx.globalAlpha = p.a;
        ctx.fillStyle = color;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    }
    resize(); make(); tick();
    window.addEventListener('resize', () => { resize(); make(); });
  }

  // ---------------------------------------------------------------------------
  // History panel + settings modal wiring
  // ---------------------------------------------------------------------------
  function toggleHistory(force) {
    const open = force !== undefined ? force : el.historyPanel.hidden;
    el.historyPanel.hidden = !open;
    el.calc.classList.toggle('with-panel', open);
    if (open) renderHistory();
  }

  function openSettings() { $('#settings-modal').hidden = false; }
  function closeSettings() { $('#settings-modal').hidden = true; }

  function wireControls() {
    // Top bar
    $('#btn-history').addEventListener('click', () => toggleHistory());
    $('#btn-theme').addEventListener('click', cycleTheme);
    $('#btn-settings').addEventListener('click', openSettings);
    $('#btn-fullscreen').addEventListener('click', toggleFullscreen);
    $('#btn-power').addEventListener('click', powerToggle);

    // Mode tabs
    $$('.mode-tab').forEach((t) => t.addEventListener('click', () => { Sound.play('toggle'); setMode(t.dataset.mode); }));

    // Keypad delegation
    el.keypad.addEventListener('click', (e) => {
      const btn = e.target.closest('.key');
      if (!btn || btn.disabled) return;
      flash(btn);
      handleAction(btn.dataset.action, btn.dataset.value, btn);
    });

    // Display: double-click to copy result
    el.main.addEventListener('dblclick', () => copyText(el.main.textContent.replace(/,/g, '')));

    // Base rows (programmer)
    el.baseRows.addEventListener('click', (e) => {
      const row = e.target.closest('.base-row');
      if (!row) return;
      switchBase(Number(row.dataset.base));
    });

    // History panel
    $('#history-close').addEventListener('click', () => toggleHistory(false));
    $('#history-clear').addEventListener('click', clearHistory);
    $('#history-export').addEventListener('click', exportHistory);
    $('#history-import').addEventListener('click', () => $('#history-file').click());
    $('#history-file').addEventListener('change', (e) => { if (e.target.files[0]) importHistory(e.target.files[0]); });
    $$('.panel-tab').forEach((t) => t.addEventListener('click', () => {
      historyFilter = t.dataset.filter;
      $$('.panel-tab').forEach((x) => x.classList.toggle('is-active', x === t));
      renderHistory();
    }));

    // Settings modal
    $('#settings-close').addEventListener('click', closeSettings);
    $('#settings-modal').addEventListener('click', (e) => { if (e.target.id === 'settings-modal') closeSettings(); });
    $('#settings-reset').addEventListener('click', resetSettings);

    bindToggle('set-sound', 'sound', (v) => { Sound.setMuted(!v); el.chipMute.classList.toggle('is-off', v); if (v) Sound.play('toggle'); });
    bindToggle('set-grouping', 'grouping', render);
    bindToggle('set-rgb', 'rgb', (v) => el.calc.classList.toggle('rgb', v));
    bindToggle('set-reduce', 'reduce', (v) => el.root.classList.toggle('reduce-motion', v));

    $('#set-brightness').addEventListener('input', (e) => {
      state.settings.brightness = Number(e.target.value);
      el.screen.style.setProperty('--brightness', state.settings.brightness / 100);
      saveSettings();
    });
    $$('#set-angle button').forEach((b) => b.addEventListener('click', () => {
      state.angle = b.dataset.angle; Storage3D.set('angle', state.angle); updateModeChips();
    }));

    document.addEventListener('keydown', onKeydown);
    window.addEventListener('beforeunload', () => Storage3D.set('history', state.history));
  }

  function bindToggle(id, key, after) {
    const input = $('#' + id);
    input.addEventListener('change', () => {
      state.settings[key] = input.checked;
      saveSettings();
      if (after) after(input.checked);
    });
  }

  function switchBase(base) {
    // Reinterpret the current value into the new base.
    const val = currentValue();
    state.base = base;
    Storage3D.set('base', base);
    state.expr = Format.toBase(val, base);
    state.justEvaluated = false;
    applyHexAvailability();
    updateModeChips();
    render();
    toast(baseName(base));
  }

  function resetSettings() {
    state.settings = { sound: false, grouping: true, rgb: false, float: true, tilt: true, reduce: false, brightness: 100, theme: 'midnight' };
    saveSettings();
    applyTheme('midnight');
    applySettings();
    render();
    toast('Settings reset');
  }

  // ---------------------------------------------------------------------------
  // Power toggle (screen off animation)
  // ---------------------------------------------------------------------------
  let powered = true;
  function powerToggle() {
    powered = !powered;
    el.calc.classList.toggle('powered-off', !powered);
    Sound.play(powered ? 'powerOn' : 'powerOff');
  }

  // ---------------------------------------------------------------------------
  // Boot sequence
  // ---------------------------------------------------------------------------
  function boot() {
    const bootEl = $('#boot');
    if (state.settings.reduce || prefersReducedMotion()) {
      bootEl.remove();
      Sound.play('powerOn');
      return;
    }
    setTimeout(() => Sound.play('powerOn'), 300);
    setTimeout(() => {
      bootEl.classList.add('done');
      setTimeout(() => bootEl.remove(), 700);
    }, 1700);
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  function init() {
    applyTheme(state.settings.theme);
    buildThemeSwatches();
    renderKeypad();
    applySettings();
    updateMemoryChip();
    updateModeChips();
    setMode(state.mode);
    renderHistory();
    wireControls();
    initTilt();
    initDrag();
    initRipples();
    initParticles();
    render();
    boot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
