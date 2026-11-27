import assert from "node:assert/strict";
import test from "node:test";
import { compareLeases, monthlyAmount, parseDeposit, parseRate } from "../calculator.js";

const exampleDeposit = 300_000_000n;

function compare(annualReturn, conversionRate, share, deposit = exampleDeposit) {
  return compareLeases(deposit, parseRate(annualReturn), parseRate(conversionRate), share);
}

test("the opening example favors 전세 by ₩250,000 per month", () => {
  assert.deepEqual(compare("4", "6", 50), {
    wolseDeposit: 150_000_000n, monthlyRent: 750_000n,
    jeonseCost: 1_000_000n, wolseCost: 1_250_000n,
  });
  assert.equal(monthlyAmount(10_000_000n, parseRate("6")), 50_000n);
});

test("an 8% savings return favors 월세 by ₩250,000", () => {
  const result = compare("8", "6", 50);
  assert.equal(result.jeonseCost, 2_000_000n);
  assert.equal(result.wolseCost, 1_750_000n);
});

test("the slider ranges from all rent to a full refundable deposit", () => {
  assert.deepEqual(compare("4", "6", 0), {
    wolseDeposit: 0n, monthlyRent: 1_500_000n,
    jeonseCost: 1_000_000n, wolseCost: 1_500_000n,
  });
  assert.deepEqual(compare("4", "6", 100), {
    wolseDeposit: exampleDeposit, monthlyRent: 0n,
    jeonseCost: 1_000_000n, wolseCost: 1_000_000n,
  });
});

test("equal decimal rates tie at every slider position", () => {
  for (let share = 0; share <= 100; share++) {
    const result = compare("4.125", "4.1250", share, 300_000_001n);
    assert.equal(result.jeonseCost, result.wolseCost);
  }
});

test("zero rates remove the corresponding monthly cost", () => {
  assert.equal(compare("0", "6", 50).wolseCost, 750_000n);
  assert.equal(compare("4", "0", 50).wolseCost, 500_000n);
  const free = compare("0", "0", 0);
  assert.equal(free.jeonseCost, 0n);
  assert.equal(free.wolseCost, 0n);
});

test("round the deposit to whole won and round each total after adding its components", () => {
  assert.equal(compare("4", "6", 50, 101n).wolseDeposit, 51n);
  // Half a won of interest and half a won of rent make one won together.
  assert.equal(compare("6", "6", 50, 200n).wolseCost, 1n);
  const result = compare("4", "8", 50, 120n);
  assert.equal(result.jeonseCost, 0n);
  assert.equal(result.wolseCost, 1n);
});

test("money and percentage inputs accept grouped won and nonnegative decimal rates", () => {
  assert.equal(parseDeposit(" ₩300,000,000 "), exampleDeposit);
  assert.equal(parseDeposit("300000000"), exampleDeposit);
  assert.deepEqual(parseRate(" .5 "), { units: 5n, scale: 10n });
  for (const invalid of ["", "0", "-1", "1.5", "12,50", "100 won"]) {
    assert.equal(parseDeposit(invalid), null);
  }
  for (const invalid of ["", ".", "-2", "4..5", "Infinity", "NaN"]) {
    assert.equal(parseRate(invalid), null);
  }
});

test("a missing return still allows rent to be shown, and an absent deposit clears all totals", () => {
  const missingReturn = compareLeases(exampleDeposit, null, parseRate("6"), 50);
  assert.equal(missingReturn.monthlyRent, 750_000n);
  assert.equal(missingReturn.jeonseCost, null);
  assert.equal(missingReturn.wolseCost, null);
  const missingDeposit = compareLeases(null, parseRate("4"), parseRate("6"), 50);
  assert.deepEqual(missingDeposit, { wolseDeposit: null, monthlyRent: null, jeonseCost: null, wolseCost: null });
});
