# NOVA · Premium 3D Calculator

An ultra-realistic, award-winning-style calculator built with **vanilla HTML, CSS,
and JavaScript** — no frameworks, no build step, no dependencies. It looks and feels
like a premium physical calculator floating on a desk, complete with neumorphic
depth, glassmorphism, an animated aurora background, mouse-tilt parallax, synthesized
haptic-style sounds, and a real, correct math engine.

![Modes: Standard · Scientific · Programmer](https://img.shields.io/badge/modes-Standard%20%C2%B7%20Scientific%20%C2%B7%20Programmer-00e6a8)

---

## ✨ Features

### Three calculators in one
| Mode | Highlights |
|------|-----------|
| **Standard** | Everyday arithmetic, memory keys, %, √, x², 1/x |
| **Scientific** | Full expression engine with PEMDAS, parentheses, trig (deg/rad), inverse & hyperbolic functions, log/ln, powers, roots, factorial, constants (π, e), mod, random |
| **Programmer** | HEX / DEC / OCT / BIN with live cross-base readout, bitwise AND · OR · XOR · NOT · LSH · RSH · MOD (64-bit, BigInt-backed) |

### Real math, correctly
- Hand-written **tokenizer → shunting-yard → RPN evaluator** (`js/parser.js`)
- Correct operator precedence & associativity (`2^3^2 = 512`, right-associative)
- Implicit multiplication (`2π`, `3(4)`, `(1+2)(3+4)`)
- Factorial via exact integers and the Lanczos **gamma** approximation for non-integers
- Degree/radian aware trigonometry
- Friendly error handling: divide-by-zero, overflow, `NaN`, malformed input, mismatched parentheses

### Premium UI / UX
- Layered shadows, metallic body sheen, rounded bezel, ambient floor light
- **Neumorphic** buttons with real press depth, ripple, glow, and hover lift
- **Glassmorphism** panels with backdrop blur
- OLED / green-LED style display with scanlines, glow, and a **live result preview**
- Animated **aurora + floating orbs + particle canvas** background
- **Mouse-tilt** 3D parallax (honours reduced-motion) and a **draggable** body
- **Power-on / boot** animation and a screen power toggle
- Optional **RGB glow** ring

### Everything persistent (localStorage)
- **History** — last 100 calculations with timestamps, reuse, pin/favorite, delete, clear, **export/import JSON**
- **Memory** — MC / MR / MS / M+ / M− retained between refreshes
- **Theme**, **angle unit**, **base**, and all **settings** remembered

### 7 themes
Midnight · Dark · Light · Cyberpunk · Glass · Neon · Classic — each a full palette,
auto-saved, with an instant swatch picker in Settings.

### Sound (synthesized — zero audio files)
Click, equals, toggle, error, power-on and power-off tones generated live with the
**Web Audio API**. Mute from Settings.

### Accessibility & input
- Full **keyboard** support (digits, operators, `Enter`, `Esc`, `Delete`,
  `Backspace`, `( )`, `!`, `^`, `%`, plus `H` history, `T` theme, `F` fullscreen,
  `Ctrl+Z/Y` undo/redo, `Ctrl+C/V` copy/paste)
- **ARIA** labels, roles, live regions, visible focus states
- `prefers-reduced-motion` and `prefers-contrast` respected
- Large touch targets, fully **responsive** (desktop → phone, portrait & landscape)

### Extra touches
Copy result (double-click display or `Ctrl+C`), paste a number, fullscreen mode,
undo/redo, screen-brightness slider, live expression preview, thousands separators,
and automatic scientific notation for very large / very small magnitudes.

---

## 🚀 Getting started

There is **no build step and no install**. Two ways to run it:

### Option A — just open it
Double-click `index.html`, or drag it into any modern browser. Everything works from
the local file, including saved history and themes.

### Option B — serve it (recommended for a clean origin & clipboard APIs)
```bash
# Python 3
python -m http.server 8000

# or Node
npx serve .
```
Then visit **http://localhost:8000**.

> Works in any current version of Chrome, Edge, Firefox, and Safari.

---

## 🗂 Project structure

```
calculator/
├── index.html          # Markup: background, display, keypad host, panels, modals
├── css/
│   └── style.css       # Design tokens + 7 themes, 3D body, keys, panels, responsive
├── js/
│   ├── storage.js      # Safe namespaced localStorage wrapper
│   ├── parser.js       # Tokenizer → shunting-yard → RPN math engine
│   ├── format.js       # Number formatting, base conversion, bitwise ops
│   ├── sound.js        # Web Audio synthesized UI sounds
│   └── app.js          # Controller: state, keypad, modes, history, memory, UI
└── README.md
```

Scripts are plain classic scripts (not ES modules) loaded in dependency order, so the
app runs directly from `file://` with no server or bundler.

---

## ⌨️ Keyboard shortcuts

| Key | Action | Key | Action |
|-----|--------|-----|--------|
| `0–9` `.` | Digits | `Enter` / `=` | Evaluate |
| `+ - * /` | Operators | `Backspace` | Delete last |
| `^` | Power | `Delete` | Clear entry (CE) |
| `( )` | Parentheses | `Escape` | Clear all (C) |
| `%` | Percent | `H` | History |
| `!` | Factorial | `T` | Cycle theme |
| `a–f` | Hex digits (Programmer) | `F` | Fullscreen |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo | `Ctrl+C` / `Ctrl+V` | Copy / Paste |

---

## 🧠 How the engine works

1. **`tokenize()`** turns the raw string into number, operator, function, paren, and
   postfix (`!`, `%`) tokens — normalising display glyphs (`× ÷ − π √`) to internal
   symbols and detecting implicit multiplication.
2. **`toRPN()`** runs the shunting-yard algorithm, resolving unary `+/−`, function
   application, and precedence/associativity into Reverse Polish Notation.
3. **`evalRPN()`** evaluates the RPN stack, applying the angle mode to trig functions.

Programmer mode uses a separate compact **BigInt** evaluator with a C-like precedence
table so bitwise results are exact across all four bases.

---

## 🎨 Customising

- **Add a theme:** append an entry to `THEMES` in `js/app.js` and a matching
  `[data-theme="…"]` block of CSS variables in `css/style.css`.
- **Add a function:** add it to `FUNCTIONS` in `js/parser.js`; it becomes usable in
  any expression immediately, and you can bind a button in the `LAYOUTS` table in
  `js/app.js`.

---

## 📄 License

Free to use, learn from, and adapt for your own portfolio.
