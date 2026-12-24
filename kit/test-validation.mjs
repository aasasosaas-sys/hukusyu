import assert from 'node:assert/strict';
import { validate, load } from './build.mjs';
const day = await load('kit/example.mjs');
const slide = day.topics[0].slides[0];
const test = (attrs, pass) => {
  slide.d.svg = `<svg viewBox="0 0 400 300"><text ${attrs}>test</text></svg>`;
  const { E } = validate(day, day.date);
  assert.equal(E.length === 0, pass, E.join('; '));
};
test('data-until="2"',true);
test("data-s='2' data-until='3'",true);
test('data-until="0"',false);
test('data-until="9"',false);
test('data-until="not-a-number"',false);
test('data-s="3" data-until="2"',false);
console.log('SVG表示期間の境界テスト合格');
