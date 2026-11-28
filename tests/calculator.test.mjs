import assert from "node:assert/strict";
import test from "node:test";
import { brokerageFee, compareLeases, parseApy, parseDeposit, parseRate, parseWon } from "../calculator.js";

const exampleDeposit = 300_000_000n;

function compare(wolseDeposit, monthlyRent, annualReturn = "4", jeonseDeposit = exampleDeposit) {
  return compareLeases(jeonseDeposit, parseRate(annualReturn), wolseDeposit, monthlyRent);
}

test("the opening example favors 월세 by ₩520,833 per month", () => {
  assert.deepEqual(compareLeases(500_000_000n, parseApy("3.5"), 150_000_000n, 750_000n, {
    cashAvailable: 300_000_000n,
    rate: parseRate("5"),
  }), { jeonseCost: 1_708_333n, wolseCost: 1_187_500n });
});

test("each option borrows the portion of its deposit beyond the available cash", () => {
  const deposit = 500_000_000n;
  const savingsRate = parseApy("3.5");
  const cashAvailable = 100_000_000n;
  assert.deepEqual(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("2.05"),
  }), { jeonseCost: 975_000n, wolseCost: 1_127_083n });
  assert.deepEqual(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("6.25"),
  }), { jeonseCost: 2_375_000n, wolseCost: 1_302_083n });
});

test("the two parts of each deposit cost are rounded together", () => {
  assert.deepEqual(compareLeases(150n, parseApy("4.0"), 150n, 1n, {
    cashAvailable: 75n,
    rate: parseRate("4.000"),
  }), { jeonseCost: 1n, wolseCost: 2n });
});

test("fully financed deposits can be priced with just the loan rate", () => {
  const wolseDeposit = 150_000_000n;
  assert.deepEqual(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: 0n,
    rate: parseRate("3"),
  }), { jeonseCost: 750_000n, wolseCost: 1_125_000n });
  assert.deepEqual(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: 0n,
    rate: parseRate("0"),
  }), { jeonseCost: 0n, wolseCost: 750_000n });
});

test("a cash-only option can be compared with just the savings rate", () => {
  const savingsRate = parseApy("4");
  const wolseDeposit = 150_000_000n;
  assert.deepEqual(compareLeases(exampleDeposit, savingsRate, wolseDeposit, 750_000n, {
    cashAvailable: exampleDeposit + 1n,
  }), { jeonseCost: 1_000_000n, wolseCost: 1_250_000n });
  assert.deepEqual(compareLeases(exampleDeposit, savingsRate, wolseDeposit, 750_000n, {
    cashAvailable: wolseDeposit,
  }), { jeonseCost: null, wolseCost: 1_250_000n });
});

test("invalid financing inputs clear only the options that have a deposit", () => {
  const savingsRate = parseApy("4");
  for (const financing of [
    { cashAvailable: 100_000_000n },
    { cashAvailable: null, rate: parseRate("4") },
    { cashAvailable: -1n, rate: parseRate("4") },
  ]) {
    assert.deepEqual(compareLeases(exampleDeposit, savingsRate, 150_000_000n, 750_000n, financing), {
      jeonseCost: null,
      wolseCost: null,
    });
    assert.deepEqual(compareLeases(exampleDeposit, savingsRate, 0n, 750_000n, financing), {
      jeonseCost: null,
      wolseCost: 750_000n,
    });
  }
});

test("an 8% savings return favors 월세 by ₩250,000", () => {
  const result = compare(150_000_000n, 750_000n, "8");
  assert.equal(result.jeonseCost, 2_000_000n);
  assert.equal(result.wolseCost, 1_750_000n);
});

test("changing the deposit alone crosses break-even with rent fixed at ₩750,000", () => {
  assert.equal(compare(0n, 750_000n).wolseCost, 750_000n);
  assert.equal(compare(75_000_000n, 750_000n).wolseCost, 1_000_000n);
  assert.equal(compare(exampleDeposit, 750_000n).wolseCost, 1_750_000n);
});

test("changing rent alone crosses break-even with the 월세 deposit fixed", () => {
  assert.equal(compare(150_000_000n, 499_999n).wolseCost, 999_999n);
  assert.equal(compare(150_000_000n, 500_000n).wolseCost, 1_000_000n);
  assert.equal(compare(150_000_000n, 500_001n).wolseCost, 1_000_001n);
});

test("zero deposits, rent, and savings returns are valid 월세 scenarios", () => {
  assert.equal(compare(0n, 0n).wolseCost, 0n);
  assert.deepEqual(compare(exampleDeposit, 0n), { jeonseCost: 1_000_000n, wolseCost: 1_000_000n });
  assert.deepEqual(compare(exampleDeposit, 750_000n, "0"), { jeonseCost: 0n, wolseCost: 750_000n });
});

test("fractional rates and exact off-slider amounts round to whole-won totals", () => {
  assert.deepEqual(compare(150_000_001n, 749_999n, "4.125"), { jeonseCost: 1_031_250n, wolseCost: 1_265_624n });
  assert.deepEqual(compare(149n, 1n, "4", 150n), { jeonseCost: 1n, wolseCost: 1n });
});

test("money and percentage inputs accept grouped won and nonnegative decimal rates", () => {
  assert.equal(parseDeposit(" ₩300,000,000 "), exampleDeposit);
  assert.equal(parseDeposit("300000000"), exampleDeposit);
  assert.equal(parseWon("₩0"), 0n);
  assert.equal(parseWon("750,001"), 750_001n);
  assert.equal(parseWon("-1"), null);
  assert.deepEqual(parseRate(" .5 "), { units: 5n, scale: 10n });
  assert.deepEqual(parseApy("4.125"), { units: 41n, scale: 10n });
  assert.deepEqual(parseApy("4.15"), { units: 42n, scale: 10n });
  assert.deepEqual(parseApy("0"), { units: 0n, scale: 10n });
  assert.equal(parseApy("-0.1"), null);
  for (const invalid of ["", "0", "-1", "1.5", "12,50", "100 won"]) {
    assert.equal(parseDeposit(invalid), null);
  }
  for (const invalid of ["", ".", "-2", "4..5", "Infinity", "NaN"]) {
    assert.equal(parseRate(invalid), null);
  }
});

test("incomplete inputs clear only the totals that use them", () => {
  assert.deepEqual(compareLeases(exampleDeposit, null, 0n, 0n), { jeonseCost: null, wolseCost: null });
  assert.deepEqual(compare(0n, 750_000n, "4", null), { jeonseCost: null, wolseCost: 750_000n });
  assert.deepEqual(compare(null, 750_000n), { jeonseCost: 1_000_000n, wolseCost: null });
  assert.deepEqual(compare(150_000_000n, null), { jeonseCost: 1_000_000n, wolseCost: null });
});

test("residential brokerage uses the rate and won cap for the transaction bracket", () => {
  for (const [deposit, maxRateTenths, wonCap, fee] of [
    [49_999_999n, 5n, 200_000n, 200_000n],
    [50_000_000n, 4n, 300_000n, 200_000n],
    [99_999_999n, 4n, 300_000n, 300_000n],
    [100_000_000n, 3n, null, 300_000n],
    [599_999_999n, 3n, null, 1_799_999n],
    [600_000_000n, 4n, null, 2_400_000n],
    [1_199_999_999n, 4n, null, 4_799_999n],
    [1_200_000_000n, 5n, null, 6_000_000n],
    [1_499_999_999n, 5n, null, 7_499_999n],
    [1_500_000_000n, 6n, null, 9_000_000n],
  ]) {
    assert.deepEqual(brokerageFee(deposit), { maxRateTenths, wonCap, rateCapped: false, fee });
  }
});

test("Wolse brokerage switches from 70 to 100 months of rent at the 50-million-won threshold", () => {
  const deposit = 10_000_000n;
  assert.equal(brokerageFee(deposit, 399_999n).fee, 189_999n);
  assert.equal(brokerageFee(deposit, 400_000n).fee, 200_000n);
  assert.equal(brokerageFee(150_000_000n, 750_000n).fee, 675_000n);
  assert.equal(brokerageFee(0n, 0n).fee, 0n);
});

test("brokerage allows exact lower rates and applies both legal limits to the fee", () => {
  const deposit = 500_000_000n;
  assert.equal(brokerageFee(deposit, 0n, parseRate("0.257")).fee, 1_285_000n);
  assert.equal(brokerageFee(deposit, 0n, parseRate("0")).fee, 0n);
  assert.deepEqual(brokerageFee(deposit, 0n, parseRate("0.30000001")), {
    maxRateTenths: 3n, wonCap: null, rateCapped: true, fee: 1_500_000n,
  });
  assert.equal(brokerageFee(49_000_000n, 0n, parseRate("0.45")).fee, 200_000n);
  assert.equal(brokerageFee(80_000_000n, 0n, parseRate("0.39")).fee, 300_000n);
  assert.equal(brokerageFee(80_000_000n, 0n, parseRate("0.32")).fee, 256_000n);
});

test("brokerage requires valid deposits and rent", () => {
  assert.equal(brokerageFee(null), null);
  assert.equal(brokerageFee(0n, null), null);
  assert.equal(brokerageFee(-1n), null);
});
