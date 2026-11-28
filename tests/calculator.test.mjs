import assert from "node:assert/strict";
import test from "node:test";
import { brokerageFee, compareLeases, parseApy, parseDeposit, parseRate, parseWon } from "../calculator.js";

const exampleDeposit = 300_000_000n;

function netCosts({ jeonseCost, wolseCost }) {
  return { jeonseCost, wolseCost };
}

function compare(wolseDeposit, monthlyRent, annualReturn = "4", jeonseDeposit = exampleDeposit, cashAvailable = exampleDeposit) {
  return netCosts(compareLeases(jeonseDeposit, parseRate(annualReturn), wolseDeposit, monthlyRent, { cashAvailable }));
}

test("the opening example favors 월세 by ₩520,833 per month", () => {
  assert.deepEqual(compareLeases(500_000_000n, parseApy("3.5"), 150_000_000n, 750_000n, {
    cashAvailable: 300_000_000n,
    rate: parseRate("5"),
  }), {
    jeonseCost: 833_333n,
    wolseCost: 312_500n,
    jeonse: { loanNeeded: 200_000_000n, investableCash: 0n, loanInterest: 833_333n, investmentInterest: 0n },
    wolse: { loanNeeded: 0n, investableCash: 150_000_000n, loanInterest: 0n, investmentInterest: 437_500n },
  });
});

test("each option borrows the portion of its deposit beyond the available cash", () => {
  const deposit = 500_000_000n;
  const savingsRate = parseApy("3.5");
  const cashAvailable = 100_000_000n;
  assert.deepEqual(netCosts(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("2.05"),
  })), { jeonseCost: 683_333n, wolseCost: 835_417n });
  assert.deepEqual(netCosts(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("6.25"),
  })), { jeonseCost: 2_083_333n, wolseCost: 1_010_417n });
});

test("each net cost subtracts the whole-won amount of investment interest shown", () => {
  const result = compareLeases(150n, parseApy("4.0"), 150n, 1n, { cashAvailable: 300n });
  assert.equal(result.jeonse.investmentInterest, 1n);
  assert.equal(result.wolse.investmentInterest, 1n);
  assert.deepEqual(netCosts(result), { jeonseCost: -1n, wolseCost: 0n });
});

test("fully financed deposits can be priced with just the loan rate", () => {
  const wolseDeposit = 150_000_000n;
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: 0n,
    rate: parseRate("3"),
  })), { jeonseCost: 750_000n, wolseCost: 1_125_000n });
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: 0n,
    rate: parseRate("0"),
  })), { jeonseCost: 0n, wolseCost: 750_000n });
});

test("a cash-only option can be compared with just the savings rate", () => {
  const savingsRate = parseApy("4");
  const wolseDeposit = 150_000_000n;
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, savingsRate, wolseDeposit, 750_000n, {
    cashAvailable: 450_000_000n,
  })), { jeonseCost: -500_000n, wolseCost: -250_000n });
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: wolseDeposit,
  })), { jeonseCost: null, wolseCost: 750_000n });
});

test("missing loan rates affect borrowing options and missing cash affects both", () => {
  const savingsRate = parseApy("4");
  const result = compareLeases(exampleDeposit, savingsRate, 0n, 750_000n, { cashAvailable: 100_000_000n });
  assert.deepEqual(netCosts(result), { jeonseCost: null, wolseCost: 416_667n });
  for (const cashAvailable of [null, -1n]) {
    const invalid = compareLeases(exampleDeposit, savingsRate, 0n, 750_000n, { cashAvailable });
    assert.deepEqual(netCosts(invalid), { jeonseCost: null, wolseCost: null });
    assert.equal(invalid.wolse.loanNeeded, 0n);
    assert.equal(invalid.wolse.investableCash, null);
  }
});

test("an 8% savings return favors 월세 by ₩250,000", () => {
  const result = compare(150_000_000n, 750_000n, "8");
  assert.equal(result.jeonseCost, 0n);
  assert.equal(result.wolseCost, -250_000n);
});

test("changing the deposit alone crosses break-even with rent fixed at ₩750,000", () => {
  assert.equal(compare(0n, 750_000n).wolseCost, -250_000n);
  assert.equal(compare(75_000_000n, 750_000n).wolseCost, 0n);
  assert.equal(compare(exampleDeposit, 750_000n).wolseCost, 750_000n);
});

test("changing rent alone crosses break-even with the 월세 deposit fixed", () => {
  assert.equal(compare(150_000_000n, 499_999n).wolseCost, -1n);
  assert.equal(compare(150_000_000n, 500_000n).wolseCost, 0n);
  assert.equal(compare(150_000_000n, 500_001n).wolseCost, 1n);
});

test("zero deposits, rent, and savings returns are valid 월세 scenarios", () => {
  assert.equal(compare(0n, 0n).wolseCost, -1_000_000n);
  assert.deepEqual(compare(exampleDeposit, 0n), { jeonseCost: 0n, wolseCost: 0n });
  assert.deepEqual(compare(exampleDeposit, 750_000n, "0"), { jeonseCost: 0n, wolseCost: 750_000n });
});

test("fractional rates and exact off-slider amounts round to whole-won totals", () => {
  assert.deepEqual(compare(150_000_001n, 749_999n, "4.125"), { jeonseCost: 0n, wolseCost: 234_374n });
  assert.deepEqual(compare(149n, 1n, "4", 150n, 150n), { jeonseCost: 0n, wolseCost: 1n });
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
  const missingApy = compareLeases(exampleDeposit, null, 0n, 0n, { cashAvailable: 450_000_000n });
  assert.deepEqual(netCosts(missingApy), { jeonseCost: null, wolseCost: null });
  assert.equal(missingApy.wolse.investableCash, 450_000_000n);
  assert.deepEqual(compare(0n, 750_000n, "4", null), { jeonseCost: null, wolseCost: -250_000n });
  assert.deepEqual(compare(null, 750_000n), { jeonseCost: 0n, wolseCost: null });
  assert.deepEqual(compare(150_000_000n, null), { jeonseCost: 0n, wolseCost: null });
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
