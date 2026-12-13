'use strict';

const assert = require('assert');
const F = require('../assets/js/formula.js');

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

function sheet(values) {
  const cells = {};
  for (const key of Object.keys(values)) cells[key] = { v: values[key] };
  return { cells: cells };
}

check('operator precedence', () => {
  assert.strictEqual(F.evaluateFormula('1+2*3', {}), 7);
  assert.strictEqual(F.evaluateFormula('(1+2)*3', {}), 9);
  assert.strictEqual(F.evaluateFormula('2^3^2', {}), 64);
});

check('cell references and ranges', () => {
  const evaluator = F.createEvaluator(sheet({ A1: '1', A2: '2', A3: '3', B1: '10' }));
  assert.strictEqual(evaluator.getCell(0, 0), 1);
  assert.strictEqual(F.evaluateFormula('SUM(A1:A3)', { getCell: evaluator.getCell }), 6);
  assert.strictEqual(F.evaluateFormula('AVERAGE(A1:A3)', { getCell: evaluator.getCell }), 2);
  assert.strictEqual(F.evaluateFormula('MAX(A1:A3)+B1', { getCell: evaluator.getCell }), 13);
});

check('formulas in cells and blanks', () => {
  const evaluator = F.createEvaluator(sheet({ A1: '2', A2: '4', A3: '=SUM(A1:A2)', B1: '=A3*2', C1: '=SUM(A1:A5)' }));
  assert.strictEqual(evaluator.getCell(2, 0), 6);
  assert.strictEqual(evaluator.getCell(0, 1), 12);
  assert.strictEqual(evaluator.getCell(0, 2), 12);
});

check('IF and text functions', () => {
  const evaluator = F.createEvaluator(sheet({ A1: '5', B1: 'hello' }));
  assert.strictEqual(F.evaluateFormula('IF(A1>3,"big","small")', { getCell: evaluator.getCell }), 'big');
  assert.strictEqual(F.evaluateFormula('IF(A1<3,"big","small")', { getCell: evaluator.getCell }), 'small');
  assert.strictEqual(F.evaluateFormula('UPPER(B1)&"!"', { getCell: evaluator.getCell }), 'HELLO!');
  assert.strictEqual(F.evaluateFormula('LEN(B1)', { getCell: evaluator.getCell }), 5);
});

check('division by zero returns error', () => {
  const value = F.evaluateFormula('1/0', {});
  assert.ok(value instanceof F.FormulaError);
  assert.strictEqual(value.code, '#DIV/0!');
});

check('circular references return error', () => {
  const evaluator = F.createEvaluator(sheet({ A1: '=B1', B1: '=A1' }));
  const value = evaluator.getCell(0, 0);
  assert.ok(value instanceof F.FormulaError);
  assert.strictEqual(value.code, '#REF!');
});

check('rounding and percent', () => {
  assert.strictEqual(F.evaluateFormula('ROUND(2.345,2)', {}), 2.35);
  assert.strictEqual(F.evaluateFormula('50%', {}), 0.5);
});

check('unknown function returns #NAME?', () => {
  const value = F.evaluateFormula('NOPE(1)', {});
  assert.ok(value instanceof F.FormulaError);
  assert.strictEqual(value.code, '#NAME?');
});

check('ref helpers round-trip', () => {
  assert.strictEqual(F.refName(0, 0), 'A1');
  assert.strictEqual(F.refName(99, 25), 'Z100');
  assert.deepStrictEqual(F.parseRef('Z100'), { row: 99, col: 25 });
});

console.log('\n' + passed + ' formula checks passed');
