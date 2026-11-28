import assert from "node:assert/strict";
import test from "node:test";
import {
  breakEvenDeposit, breakEvenJeonseDeposit, breakEvenRent, brokerageFee, compareLeases,
  parseApy, parseDeposit, parseRate, parseTaxRate, parseWon,
} from "../calculator.js";

const exampleDeposit = 300_000_000n;
const koreanTaxRates = { withholdingRate: parseTaxRate("15.4"), rentCreditRate: parseTaxRate("15") };
const feesWaived = { jeonseBrokerageRate: parseRate("0"), wolseBrokerageRate: parseRate("0") };

function netCosts({ jeonseCost, wolseCost }) {
  return { jeonseCost, wolseCost };
}

function compare(wolseDeposit, monthlyRent, annualReturn = "4", jeonseDeposit = exampleDeposit, cashAvailable = exampleDeposit) {
  return netCosts(compareLeases(jeonseDeposit, parseRate(annualReturn), wolseDeposit, monthlyRent, { cashAvailable, ...feesWaived }));
}

test("the opening example favors 월세 by ₩600,333 per month after tax and brokerage", () => {
  assert.deepEqual(compareLeases(500_000_000n, parseApy("3.5"), 150_000_000n, 750_000n, {
    cashAvailable: 300_000_000n,
    rate: parseRate("5"),
    ...koreanTaxRates,
  }), {
    jeonseCost: 895_833n,
    wolseCost: 295_500n,
    jeonse: {
      loanNeeded: 200_000_000n, investableCash: 0n, loanInterest: 833_333n, investmentInterest: 0n,
      brokerage: { maxRateTenths: 3n, wonCap: null, rateCapped: false, fee: 1_500_000n }, brokeragePerMonth: 62_500n,
    },
    wolse: {
      loanNeeded: 0n, investableCash: 150_000_000n, loanInterest: 0n, investmentInterest: 370_125n, rentCredit: 112_500n,
      brokerage: { maxRateTenths: 3n, wonCap: null, rateCapped: false, fee: 675_000n }, brokeragePerMonth: 28_125n,
    },
  });
});

test("monthly costs use each lease's term and negotiated rates within the brokerage limits", () => {
  const deposit = 200_000_000n;
  const apy = parseApy("0");
  const financing = { cashAvailable: deposit, jeonseBrokerageRate: parseRate("0.5"), wolseBrokerageRate: parseRate("0.1") };
  const yearly = compareLeases(deposit, apy, deposit, 1_000n, { ...financing, leaseMonths: 12n });
  assert.equal(yearly.jeonse.brokerage.fee, 600_000n);
  assert.equal(yearly.wolse.brokerage.fee, 200_100n);
  assert.deepEqual(netCosts(yearly), { jeonseCost: 50_000n, wolseCost: 17_675n });
  const threeYears = compareLeases(deposit, apy, deposit, 1_000n, { ...financing, leaseMonths: 36n });
  assert.deepEqual(netCosts(threeYears), { jeonseCost: 16_667n, wolseCost: 6_558n });
  const differentTerms = compareLeases(deposit, apy, deposit, 1_000n, {
    ...financing, jeonseLeaseMonths: 12n, wolseLeaseMonths: 36n,
  });
  assert.deepEqual(netCosts(differentTerms), { jeonseCost: 50_000n, wolseCost: 6_558n });
  for (const leaseMonths of [null, 0n, -1n]) {
    const invalid = compareLeases(deposit, apy, deposit, 1_000n, { ...financing, leaseMonths });
    assert.deepEqual(netCosts(invalid), { jeonseCost: null, wolseCost: null });
    assert.equal(invalid.jeonse.brokerage.fee, 600_000n);
  }
  const invalidRate = compareLeases(deposit, apy, deposit, 1_000n, { ...financing, wolseBrokerageRate: null });
  assert.deepEqual(netCosts(invalidRate), { jeonseCost: 25_000n, wolseCost: null });
  const invalidTerm = compareLeases(deposit, apy, deposit, 1_000n, { ...financing, jeonseLeaseMonths: null });
  assert.deepEqual(netCosts(invalidTerm), { jeonseCost: null, wolseCost: 9_338n });
});

test("withholding reduces both leases' savings earnings before whole-won rounding", () => {
  const result = compareLeases(500_000_000n, parseApy("3.5"), 150_000_000n, 0n, {
    cashAvailable: 600_000_000n,
    ...koreanTaxRates,
    ...feesWaived,
  });
  assert.deepEqual(netCosts(result), { jeonseCost: -246_750n, wolseCost: -1_110_375n });
  const small = compareLeases(150n, parseApy("4"), 0n, 0n, { cashAvailable: 300n, ...koreanTaxRates });
  assert.equal(small.jeonse.investmentInterest, 0n);
  assert.equal(small.wolse.investmentInterest, 1n);
});

test("the monthly rent credit uses the selected rate and caps eligible annual rent", () => {
  for (const [rent, rate, credit] of [
    [750_000n, "17", 127_500n],
    [1_000_000n, "15", 125_000n],
    [1_500_000n, "17", 141_667n],
    [1_500_000n, "0", 0n],
  ]) {
    const result = compareLeases(exampleDeposit, parseApy("0"), exampleDeposit, rent, {
      cashAvailable: exampleDeposit,
      rentCreditRate: parseTaxRate(rate),
      ...feesWaived,
    });
    assert.equal(result.wolse.rentCredit, credit);
    assert.deepEqual(netCosts(result), { jeonseCost: 0n, wolseCost: rent - credit });
  }
});

test("each option borrows the portion of its deposit beyond the available cash", () => {
  const deposit = 500_000_000n;
  const savingsRate = parseApy("3.5");
  const cashAvailable = 100_000_000n;
  assert.deepEqual(netCosts(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("2.05"),
    ...feesWaived,
  })), { jeonseCost: 683_333n, wolseCost: 835_417n });
  assert.deepEqual(netCosts(compareLeases(deposit, savingsRate, 150_000_000n, 750_000n, {
    cashAvailable,
    rate: parseRate("6.25"),
    ...feesWaived,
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
    ...feesWaived,
  })), { jeonseCost: 750_000n, wolseCost: 1_125_000n });
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: 0n,
    rate: parseRate("0"),
    ...feesWaived,
  })), { jeonseCost: 0n, wolseCost: 750_000n });
});

test("a cash-only option can be compared with just the savings rate", () => {
  const savingsRate = parseApy("4");
  const wolseDeposit = 150_000_000n;
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, savingsRate, wolseDeposit, 750_000n, {
    cashAvailable: 450_000_000n,
    ...feesWaived,
  })), { jeonseCost: -500_000n, wolseCost: -250_000n });
  assert.deepEqual(netCosts(compareLeases(exampleDeposit, null, wolseDeposit, 750_000n, {
    cashAvailable: wolseDeposit,
    ...feesWaived,
  })), { jeonseCost: null, wolseCost: 750_000n });
});

test("missing loan rates affect borrowing options and missing cash affects both", () => {
  const savingsRate = parseApy("4");
  const result = compareLeases(exampleDeposit, savingsRate, 0n, 750_000n, { cashAvailable: 100_000_000n, ...feesWaived });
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
  assert.deepEqual(parseTaxRate("15.425"), { units: 15_425n, scale: 1_000n });
  assert.deepEqual(parseTaxRate("100"), { units: 100n, scale: 1n });
  for (const invalid of ["", "-0.01", "100.0001"]) {
    assert.equal(parseTaxRate(invalid), null);
  }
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

test("break-even rent includes loan interest and investment earnings at the fixed deposit", () => {
  const jeonse = 500_000_000n;
  const wolse = 150_000_000n;
  const apy = parseApy("3.5");
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...feesWaived };
  assert.deepEqual(breakEvenRent(jeonse, apy, wolse, financing), { amount: 1_270_833n });
  assert.deepEqual(breakEvenRent(jeonse, apy, jeonse, financing), { amount: 0n });
  const invested = { cashAvailable: 600_000_000n, rate: null, ...feesWaived };
  assert.deepEqual(breakEvenRent(jeonse, parseApy("4"), wolse, invested), { amount: 1_166_667n });
});

test("break-even deposit matches the rounded costs on both sides of the cash balance", () => {
  const jeonse = 500_000_000n;
  const apy = parseApy("3.5");
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...feesWaived };
  for (const [rent, expected] of [
    [750_000n, 319_999_800n],
    [833_333n, 299_999_829n],
    [1_000_000n, 242_856_858n],
    [1_708_333n, 0n],
  ]) {
    const result = breakEvenDeposit(jeonse, apy, null, rent, financing);
    assert.deepEqual(result, { amount: expected });
    const { jeonseCost, wolseCost } = compareLeases(jeonse, apy, result.amount, rent, financing);
    assert.equal(jeonseCost, wolseCost);
  }
  assert.deepEqual(breakEvenDeposit(jeonse, apy, 320_000_000n, 750_000n, financing), { amount: 320_000_000n });
});

test("break-even rent includes the changing brokerage fee below and above the credit cap", () => {
  const apy = parseApy("3.5");
  const jeonse = 500_000_000n;
  const wolse = 150_000_000n;
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...koreanTaxRates };
  for (const [loanRate, creditRate, expected] of [
    ["1", "15", 673_092n],
    ["5", "15", 1_355_267n],
    ["5", "0", 1_231_810n],
    ["5", "100", 2_054_855n],
  ]) {
    const adjusted = { ...financing, rate: parseRate(loanRate), rentCreditRate: parseTaxRate(creditRate) };
    const result = breakEvenRent(jeonse, apy, wolse, adjusted);
    assert.deepEqual(result, { amount: expected });
    const { jeonseCost, wolseCost } = compareLeases(jeonse, apy, wolse, result.amount, adjusted);
    assert.equal(jeonseCost, wolseCost);
  }
});

test("break-even deposit includes brokerage, rent credit, and after-tax savings", () => {
  const apy = parseApy("3.5");
  const jeonse = 500_000_000n;
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...koreanTaxRates };
  for (const [rent, expected] of [
    [750_000n, 349_271_640n],
    [1_000_000n, 288_749_139n],
  ]) {
    const result = breakEvenDeposit(jeonse, apy, null, rent, financing);
    assert.deepEqual(result, { amount: expected });
    const { jeonseCost, wolseCost } = compareLeases(jeonse, apy, result.amount, rent, financing);
    assert.equal(jeonseCost, wolseCost);
  }
});

test("break-even Jeonse finds deposits on both sides of the cash balance", () => {
  const apy = parseApy("3.5");
  const wolse = 150_000_000n;
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...koreanTaxRates };
  const separateTerms = { ...financing, jeonseLeaseMonths: 12n, wolseLeaseMonths: 36n };
  const negotiatedRates = {
    ...financing, jeonseBrokerageRate: parseRate("0.25"), wolseBrokerageRate: parseRate("0.13"),
  };
  for (const [rent, options, expected] of [
    [750_000n, financing, 360_116_280n],
    [100_000n, financing, 183_268_694n],
    [750_000n, separateTerms, 347_801_880n],
    [750_000n, negotiatedRates, 358_141_560n],
  ]) {
    const result = breakEvenJeonseDeposit(null, apy, wolse, rent, options);
    assert.deepEqual(result, { amount: expected });
    const { jeonseCost, wolseCost } = compareLeases(result.amount, apy, wolse, rent, options);
    assert.equal(jeonseCost, wolseCost);
  }
  const alreadyEven = 360_116_400n;
  assert.deepEqual(breakEvenJeonseDeposit(alreadyEven, apy, wolse, 750_000n, financing), { amount: alreadyEven });
});

test("break-even Jeonse requires a positive deposit and an exact cost match", () => {
  const apy = parseApy("0");
  const noMatch = { amount: null, reason: "noMatch" };
  const cashOnly = { cashAvailable: 1_000_000_000n, leaseMonths: 1n };
  assert.deepEqual(breakEvenJeonseDeposit(500_000_000n, apy, 0n, 1_700_000n, cashOnly), noMatch);
  const borrowed = { cashAvailable: 0n, rate: parseRate("1200"), ...feesWaived };
  assert.deepEqual(breakEvenJeonseDeposit(500_000_000n, apy, 0n, 0n, borrowed), noMatch);
  assert.deepEqual(breakEvenJeonseDeposit(null, apy, 0n, 0n, { ...borrowed, rate: parseRate("0") }), { amount: 1n });
  assert.deepEqual(breakEvenJeonseDeposit(null, apy, 0n, null, borrowed), { amount: null, reason: "missingInputs" });
});

test("both break-even calculations use the separate lease terms", () => {
  const apy = parseApy("3.5");
  const jeonse = 500_000_000n;
  const wolse = 150_000_000n;
  const rent = 750_000n;
  const financing = {
    cashAvailable: 300_000_000n, rate: parseRate("5"), ...koreanTaxRates,
    jeonseLeaseMonths: 12n, wolseLeaseMonths: 36n,
  };
  assert.deepEqual(breakEvenRent(jeonse, apy, wolse, financing), { amount: 1_429_049n });
  assert.deepEqual(breakEvenDeposit(jeonse, apy, wolse, rent, financing), { amount: 368_137_080n });
  const invalidTerm = { ...financing, wolseLeaseMonths: null };
  assert.deepEqual(breakEvenRent(jeonse, apy, wolse, invalidTerm), { amount: null, reason: "missingInputs" });
  assert.deepEqual(breakEvenDeposit(jeonse, apy, wolse, rent, invalidTerm), { amount: null, reason: "missingInputs" });
});

test("break-even reports missing inputs and impossible matches", () => {
  const jeonse = 500_000_000n;
  const wolse = 150_000_000n;
  const apy = parseApy("3.5");
  const financing = { cashAvailable: 300_000_000n, rate: parseRate("5"), ...feesWaived };
  const missingInputs = { amount: null, reason: "missingInputs" };
  const noMatch = { amount: null, reason: "noMatch" };
  assert.deepEqual(breakEvenRent(jeonse, apy, null, financing), missingInputs);
  assert.deepEqual(breakEvenDeposit(jeonse, apy, wolse, null, financing), missingInputs);
  assert.deepEqual(breakEvenDeposit(jeonse, null, wolse, 1_000_000n, financing), missingInputs);
  assert.deepEqual(breakEvenRent(jeonse, apy, 600_000_000n, financing), noMatch);
  assert.deepEqual(breakEvenDeposit(jeonse, apy, wolse, 1_708_334n, financing), noMatch);
  assert.deepEqual(breakEvenDeposit(jeonse, parseApy("0"), wolse, 1_000_000n, financing), noMatch);
  const steepLoan = { cashAvailable: 0n, rate: parseRate("2400"), ...feesWaived };
  assert.deepEqual(breakEvenDeposit(10n, apy, 0n, 1n, steepLoan), noMatch);
});

test("break-even handles flat costs and exact amounts beyond the safe-integer range", () => {
  const apy = parseApy("0");
  const financing = { cashAvailable: 0n, rate: parseRate("0"), ...feesWaived };
  assert.deepEqual(breakEvenDeposit(500_000_000n, apy, 150_000_000n, 0n, financing), { amount: 150_000_000n });
  const jeonse = 9_007_199_254_740_993n;
  const wholeWonRate = { cashAvailable: 0n, rate: parseRate("1200"), ...feesWaived };
  assert.deepEqual(breakEvenDeposit(jeonse, apy, 0n, 123n, wholeWonRate), { amount: jeonse - 123n });
  assert.deepEqual(breakEvenRent(jeonse, apy, jeonse - 123n, wholeWonRate), { amount: 123n });
});

test("break-even reports when a jump in the brokerage schedule skips an exact tie", () => {
  const apy = parseApy("0");
  const financing = { cashAvailable: 1_000_000_000n, leaseMonths: 1n };
  const noMatch = { amount: null, reason: "noMatch" };
  assert.deepEqual(breakEvenRent(610_000_000n, apy, 590_000_000n, financing), noMatch);
  assert.deepEqual(breakEvenDeposit(700_000_000n, apy, 300_000_000n, 700_000n, financing), noMatch);
});

test("lower Wolse brokerage can put the break-even deposit above the Jeonse deposit", () => {
  const jeonse = 100_000_000n;
  const apy = parseApy("0");
  const financing = { cashAvailable: 0n, rate: parseRate("1200"), wolseBrokerageRate: parseRate("0") };
  assert.deepEqual(breakEvenDeposit(jeonse, apy, 0n, 0n, financing), { amount: 100_012_500n });
  const noInterest = { ...financing, rate: parseRate("0") };
  assert.deepEqual(breakEvenDeposit(jeonse, apy, 0n, 0n, noInterest), { amount: null, reason: "noMatch" });
  const brokerageOnly = { ...noInterest, wolseBrokerageRate: parseRate("0.1") };
  assert.deepEqual(breakEvenDeposit(jeonse, apy, 0n, 0n, brokerageOnly), { amount: 299_988_000n });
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
