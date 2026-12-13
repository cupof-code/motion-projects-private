(function (root) {
  'use strict';

  const ERR = {
    DIV0: '#DIV/0!',
    VALUE: '#VALUE!',
    NAME: '#NAME?',
    REF: '#REF!',
    NUM: '#NUM!',
    ERROR: '#ERROR!'
  };

  class FormulaError {
    constructor(code, detail) {
      this.code = code;
      this.detail = detail || '';
    }
    toString() { return this.code; }
  }

  function isError(value) { return value instanceof FormulaError; }

  function colName(index) {
    let name = '';
    let n = index + 1;
    while (n > 0) {
      const rem = (n - 1) % 26;
      name = String.fromCharCode(65 + rem) + name;
      n = Math.floor((n - 1) / 26);
    }
    return name;
  }

  function colIndex(name) {
    let n = 0;
    for (let i = 0; i < name.length; i++) n = n * 26 + (name.charCodeAt(i) - 64);
    return n - 1;
  }

  function refName(row, col) { return colName(col) + (row + 1); }

  function parseRef(text) {
    const match = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(text).trim());
    if (!match) return null;
    const col = colIndex(match[1].toUpperCase());
    const row = parseInt(match[2], 10) - 1;
    if (row < 0 || col < 0) return null;
    return { row: row, col: col };
  }

  class RangeValue {
    constructor(values) { this.values = values; }
  }

  function flatten(args) {
    const out = [];
    for (const arg of args) {
      if (arg instanceof RangeValue) {
        for (const row of arg.values) for (const value of row) out.push(value);
      } else {
        out.push(arg);
      }
    }
    return out;
  }

  function firstScalar(value) {
    if (value instanceof RangeValue) {
      for (const row of value.values) {
        for (const cell of row) return cell;
      }
      return undefined;
    }
    return value;
  }

  function propagate(values) {
    for (const value of values) {
      if (isError(value)) return value;
    }
    return null;
  }

  function toNumber(value) {
    value = firstScalar(value);
    if (isError(value)) return value;
    if (value === undefined || value === null || value === '') return 0;
    if (typeof value === 'number') return value;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed === '') return 0;
      const num = Number(trimmed.replace(/,/g, ''));
      if (!isNaN(num)) return num;
      return new FormulaError(ERR.VALUE);
    }
    return new FormulaError(ERR.VALUE);
  }

  function toText(value) {
    value = firstScalar(value);
    if (isError(value)) return value;
    if (value === undefined || value === null) return '';
    if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
    return String(value);
  }

  function toBoolean(value) {
    value = firstScalar(value);
    if (isError(value)) return value;
    if (value === undefined || value === null || value === '') return false;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    const text = String(value).trim().toUpperCase();
    if (text === 'TRUE') return true;
    if (text === 'FALSE' || text === '') return false;
    return Boolean(value);
  }

  function compare(a, b) {
    a = firstScalar(a);
    b = firstScalar(b);
    if (isError(a)) return a;
    if (isError(b)) return b;
    const aBlank = a === undefined || a === null || a === '';
    const bBlank = b === undefined || b === null || b === '';
    if (aBlank && bBlank) return 0;
    if (typeof a === 'number' || typeof b === 'number') {
      const an = toNumber(a);
      const bn = toNumber(b);
      if (isError(an)) return an;
      if (isError(bn)) return bn;
      return an === bn ? 0 : an < bn ? -1 : 1;
    }
    const as = String(a == null ? '' : a).toUpperCase();
    const bs = String(b == null ? '' : b).toUpperCase();
    return as === bs ? 0 : as < bs ? -1 : 1;
  }

  const FUNCS = {
    SUM: function (args) {
      let total = 0;
      for (const value of flatten(args)) {
        if (isError(value)) return value;
        if (typeof value === 'number') total += value;
        else if (typeof value === 'string' && value.trim() !== '' && !isNaN(Number(value))) total += Number(value);
      }
      return total;
    },
    AVERAGE: function (args) {
      let total = 0;
      let count = 0;
      for (const value of flatten(args)) {
        if (isError(value)) return value;
        if (typeof value === 'number') { total += value; count++; }
        else if (typeof value === 'string' && value.trim() !== '' && !isNaN(Number(value))) { total += Number(value); count++; }
      }
      return count ? total / count : new FormulaError(ERR.DIV0);
    },
    MIN: function (args) {
      const numbers = flatten(args).filter(function (v) { return typeof v === 'number'; });
      return numbers.length ? Math.min.apply(null, numbers) : 0;
    },
    MAX: function (args) {
      const numbers = flatten(args).filter(function (v) { return typeof v === 'number'; });
      return numbers.length ? Math.max.apply(null, numbers) : 0;
    },
    COUNT: function (args) {
      return flatten(args).filter(function (v) { return typeof v === 'number'; }).length;
    },
    COUNTA: function (args) {
      return flatten(args).filter(function (v) { return v !== undefined && v !== null && v !== ''; }).length;
    },
    COUNTBLANK: function (args) {
      return flatten(args).filter(function (v) { return v === undefined || v === null || v === ''; }).length;
    },
    IF: function (args) {
      const cond = toBoolean(args[0]);
      if (isError(cond)) return cond;
      if (cond) return args.length > 1 ? firstScalar(args[1]) : true;
      return args.length > 2 ? firstScalar(args[2]) : false;
    },
    IFERROR: function (args) {
      return isError(firstScalar(args[0])) ? firstScalar(args[1]) : firstScalar(args[0]);
    },
    AND: function (args) {
      for (const value of flatten(args)) {
        const bool = toBoolean(value);
        if (isError(bool)) return bool;
        if (!bool) return false;
      }
      return true;
    },
    OR: function (args) {
      for (const value of flatten(args)) {
        const bool = toBoolean(value);
        if (isError(bool)) return bool;
        if (bool) return true;
      }
      return false;
    },
    NOT: function (args) {
      const bool = toBoolean(args[0]);
      return isError(bool) ? bool : !bool;
    },
    ROUND: function (args) {
      const value = toNumber(args[0]);
      if (isError(value)) return value;
      const digits = args.length > 1 ? toNumber(args[1]) : 0;
      if (isError(digits)) return digits;
      const factor = Math.pow(10, digits);
      return Math.round(value * factor) / factor;
    },
    INT: function (args) {
      const value = toNumber(args[0]);
      return isError(value) ? value : Math.floor(value);
    },
    ABS: function (args) {
      const value = toNumber(args[0]);
      return isError(value) ? value : Math.abs(value);
    },
    SQRT: function (args) {
      const value = toNumber(args[0]);
      if (isError(value)) return value;
      return value < 0 ? new FormulaError(ERR.NUM) : Math.sqrt(value);
    },
    POWER: function (args) {
      const a = toNumber(args[0]);
      const b = toNumber(args[1]);
      if (isError(a)) return a;
      if (isError(b)) return b;
      return Math.pow(a, b);
    },
    MOD: function (args) {
      const a = toNumber(args[0]);
      const b = toNumber(args[1]);
      if (isError(a)) return a;
      if (isError(b)) return b;
      return b === 0 ? new FormulaError(ERR.DIV0) : a % b;
    },
    LEN: function (args) {
      const text = toText(args[0]);
      return isError(text) ? text : text.length;
    },
    UPPER: function (args) {
      const text = toText(args[0]);
      return isError(text) ? text : text.toUpperCase();
    },
    LOWER: function (args) {
      const text = toText(args[0]);
      return isError(text) ? text : text.toLowerCase();
    },
    TRIM: function (args) {
      const text = toText(args[0]);
      return isError(text) ? text : text.trim().replace(/\s+/g, ' ');
    },
    CONCAT: function (args) {
      let out = '';
      for (const value of flatten(args)) {
        const text = toText(value);
        if (isError(text)) return text;
        out += text;
      }
      return out;
    },
    CONCATENATE: function (args) { return FUNCS.CONCAT(args); },
    TODAY: function () {
      const now = new Date();
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return date.getTime() / 86400000 + 25569;
    },
    NOW: function () { return Date.now() / 86400000 + 25569; },
    TEXT: function (args) {
      const value = firstScalar(args[0]);
      if (isError(value)) return value;
      return String(value);
    }
  };

  function tokenize(source) {
    const tokens = [];
    const src = String(source);
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '"') {
        let value = '';
        i++;
        while (i < src.length) {
          if (src[i] === '"') {
            if (src[i + 1] === '"') { value += '"'; i += 2; continue; }
            i++;
            break;
          }
          value += src[i++];
        }
        tokens.push({ type: 'string', value: value });
        continue;
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1]))) {
        let start = i;
        while (i < src.length && /[0-9.]/.test(src[i])) i++;
        const raw = src.slice(start, i);
        const value = Number(raw);
        if (isNaN(value)) throw new FormulaError(ERR.ERROR);
        tokens.push({ type: 'number', value: value });
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let start = i;
        while (i < src.length && /[A-Za-z0-9_$.]/.test(src[i])) i++;
        const raw = src.slice(start, i);
        const upper = raw.toUpperCase();
        if (upper === 'TRUE' || upper === 'FALSE') {
          tokens.push({ type: 'boolean', value: upper === 'TRUE' });
        } else if (parseRef(raw)) {
          tokens.push({ type: 'ref', value: parseRef(raw), raw: raw });
        } else {
          tokens.push({ type: 'name', value: upper, raw: raw });
        }
        continue;
      }
      const two = src.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>') {
        tokens.push({ type: 'op', value: two }); i += 2; continue;
      }
      if ('+-*/^&=<>%'.indexOf(ch) >= 0) {
        tokens.push({ type: 'op', value: ch }); i++; continue;
      }
      if (ch === '(') { tokens.push({ type: 'lparen' }); i++; continue; }
      if (ch === ')') { tokens.push({ type: 'rparen' }); i++; continue; }
      if (ch === ',') { tokens.push({ type: 'comma' }); i++; continue; }
      if (ch === ':') { tokens.push({ type: 'colon' }); i++; continue; }
      throw new FormulaError(ERR.ERROR);
    }
    tokens.push({ type: 'eof' });
    return tokens;
  }

  function evaluateFormula(source, context) {
    const tokens = tokenize(source);
    let pos = 0;
    const ctx = context || {};

    function peek() { return tokens[pos]; }
    function next() { return tokens[pos++]; }
    function expect(type) {
      const token = next();
      if (token.type !== type) throw new FormulaError(ERR.ERROR);
      return token;
    }

    function getCell(ref) {
      if (ctx.getCell) return ctx.getCell(ref.row, ref.col);
      return undefined;
    }

    function getRange(start, end) {
      const row1 = Math.min(start.row, end.row);
      const row2 = Math.max(start.row, end.row);
      const col1 = Math.min(start.col, end.col);
      const col2 = Math.max(start.col, end.col);
      const values = [];
      for (let row = row1; row <= row2; row++) {
        const line = [];
        for (let col = col1; col <= col2; col++) line.push(getCell({ row: row, col: col }));
        values.push(line);
      }
      return new RangeValue(values);
    }

    function parseExpression() { return parseComparison(); }

    function parseComparison() {
      let left = parseConcat();
      for (;;) {
        const token = peek();
        if (token.type !== 'op' || ['=', '<>', '<', '>', '<=', '>='].indexOf(token.value) < 0) break;
        next();
        const right = parseConcat();
        const cmp = compare(left, right);
        if (isError(cmp)) return cmp;
        if (token.value === '=') left = cmp === 0;
        else if (token.value === '<>') left = cmp !== 0;
        else if (token.value === '<') left = cmp < 0;
        else if (token.value === '>') left = cmp > 0;
        else if (token.value === '<=') left = cmp <= 0;
        else left = cmp >= 0;
      }
      return left;
    }

    function parseConcat() {
      let left = parseAdditive();
      while (peek().type === 'op' && peek().value === '&') {
        next();
        const right = parseAdditive();
        const a = toText(left);
        const b = toText(right);
        if (isError(a)) return a;
        if (isError(b)) return b;
        left = a + b;
      }
      return left;
    }

    function parseAdditive() {
      let left = parseMultiplicative();
      for (;;) {
        const token = peek();
        if (token.type !== 'op' || (token.value !== '+' && token.value !== '-')) break;
        next();
        const right = parseMultiplicative();
        const a = toNumber(left);
        const b = toNumber(right);
        if (isError(a)) return a;
        if (isError(b)) return b;
        left = token.value === '+' ? a + b : a - b;
      }
      return left;
    }

    function parseMultiplicative() {
      let left = parsePower();
      for (;;) {
        const token = peek();
        if (token.type !== 'op' || (token.value !== '*' && token.value !== '/')) break;
        next();
        const right = parsePower();
        const a = toNumber(left);
        const b = toNumber(right);
        if (isError(a)) return a;
        if (isError(b)) return b;
        if (token.value === '/') left = b === 0 ? new FormulaError(ERR.DIV0) : a / b;
        else left = a * b;
      }
      return left;
    }

    function parsePower() {
      let left = parseUnary();
      while (peek().type === 'op' && peek().value === '^') {
        next();
        const right = parseUnary();
        const a = toNumber(left);
        const b = toNumber(right);
        if (isError(a)) return a;
        if (isError(b)) return b;
        left = Math.pow(a, b);
      }
      return left;
    }

    function parseUnary() {
      const token = peek();
      if (token.type === 'op' && (token.value === '-' || token.value === '+')) {
        next();
        const value = parseUnary();
        const num = toNumber(value);
        if (isError(num)) return num;
        return token.value === '-' ? -num : num;
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let value = parsePrimary();
      while (peek().type === 'op' && peek().value === '%') {
        next();
        const num = toNumber(value);
        if (isError(num)) return num;
        value = num / 100;
      }
      return value;
    }

    function parsePrimary() {
      const token = next();
      if (token.type === 'number') return token.value;
      if (token.type === 'string') return token.value;
      if (token.type === 'boolean') return token.value;
      if (token.type === 'ref') {
        if (peek().type === 'colon') {
          next();
          const endToken = expect('ref');
          return getRange(token.value, endToken.value);
        }
        return getCell(token.value);
      }
      if (token.type === 'name') {
        if (peek().type === 'lparen') {
          next();
          const args = [];
          if (peek().type !== 'rparen') {
            for (;;) {
              args.push(parseExpression());
              if (peek().type === 'comma') { next(); continue; }
              break;
            }
          }
          expect('rparen');
          const fn = FUNCS[token.value];
          if (!fn) return new FormulaError(ERR.NAME);
          try {
            return fn(args);
          } catch (err) {
            return err instanceof FormulaError ? err : new FormulaError(ERR.VALUE);
          }
        }
        return new FormulaError(ERR.NAME);
      }
      if (token.type === 'lparen') {
        const value = parseExpression();
        expect('rparen');
        return value;
      }
      return new FormulaError(ERR.ERROR);
    }

    try {
      const value = parseExpression();
      if (peek().type !== 'eof') return new FormulaError(ERR.ERROR);
      return value;
    } catch (err) {
      return err instanceof FormulaError ? err : new FormulaError(ERR.ERROR);
    }
  }

  function parseLiteral(raw) {
    if (raw === undefined || raw === null || raw === '') return undefined;
    if (typeof raw !== 'string') return raw;
    const text = raw.trim();
    if (text === '') return '';
    if (/^-?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) return Number(text);
    if (/^-?(\d{1,3}(,\d{3})+(\.\d+)?)$/.test(text)) return Number(text.replace(/,/g, ''));
    if (/^-?(\d+\.?\d*)%$/.test(text)) return Number(text.slice(0, -1)) / 100;
    if (text.toUpperCase() === 'TRUE') return true;
    if (text.toUpperCase() === 'FALSE') return false;
    return raw;
  }

  function createEvaluator(sheet) {
    const cache = new Map();
    const stack = new Set();

    function rawCell(row, col) {
      if (!sheet || !sheet.cells) return undefined;
      const cell = sheet.cells[refName(row, col)];
      return cell ? cell.v : undefined;
    }

    function getCell(row, col) {
      const key = refName(row, col);
      if (cache.has(key)) return cache.get(key);
      if (stack.has(key)) return new FormulaError(ERR.REF, 'circular');
      const raw = rawCell(row, col);
      if (typeof raw !== 'string' || raw.charAt(0) !== '=') {
        const literal = parseLiteral(raw);
        cache.set(key, literal);
        return literal;
      }
      stack.add(key);
      const value = evaluateFormula(raw.slice(1), { getCell: getCell });
      stack.delete(key);
      cache.set(key, value);
      return value;
    }

    function evaluateAll() {
      const out = {};
      if (!sheet || !sheet.cells) return out;
      for (const key of Object.keys(sheet.cells)) {
        const ref = parseRef(key);
        if (!ref) continue;
        out[key] = getCell(ref.row, ref.col);
      }
      return out;
    }

    return { getCell: getCell, evaluateAll: evaluateAll, cache: cache };
  }

  const api = {
    ERR: ERR,
    FormulaError: FormulaError,
    RangeValue: RangeValue,
    colName: colName,
    colIndex: colIndex,
    parseRef: parseRef,
    refName: refName,
    evaluateFormula: evaluateFormula,
    createEvaluator: createEvaluator,
    parseLiteral: parseLiteral,
    FUNCS: FUNCS
  };

  root.COCFormula = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
