export function parseWon(text) {
  const value = text.trim().replace(/^₩\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return null;
  return BigInt(value.replaceAll(",", ""));
}

export function parseDeposit(text) {
  const amount = parseWon(text);
  return amount === 0n ? null : amount;
}

export function parseRate(text) {
  const value = text.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;

  // Keep the entered percentage exact, including decimal rates such as 4.125%.
  const [whole, fraction = ""] = value.split(".");
  return { units: BigInt(whole + fraction), scale: 10n ** BigInt(fraction.length) };
}

function roundRatio(numerator, denominator) {
  return (numerator + denominator / 2n) / denominator;
}

export function parseApy(text) {
  const rate = parseRate(text);
  if (rate === null) return null;
  const scale = 10n;
  return { units: roundRatio(rate.units * scale, rate.scale), scale };
}

const percent = 100n;
const monthsPerYear = 12n;
const monthlyPercentDenominator = percent * monthsPerYear;
const zeroTaxRate = { units: 0n, scale: 1n };
const defaultLeaseMonths = 24n;
// Annual rent eligible for the Korean tax credit in 2026.
const annualRentCreditCap = 10_000_000n;

export function parseTaxRate(text) {
  const rate = parseRate(text);
  return rate !== null && rate.units <= percent * rate.scale ? rate : null;
}

export function afterTaxSavingsRate(rate, withholdingRate = zeroTaxRate) {
  if (rate === null || withholdingRate === null) return null;
  const taxScale = percent * withholdingRate.scale;
  return { units: rate.units * (taxScale - withholdingRate.units), scale: rate.scale * taxScale };
}

export function monthlyAmount(principal, rate) {
  if (principal === 0n) return 0n;
  if (principal === null || rate === null) return null;
  return roundRatio(principal * rate.units, monthlyPercentDenominator * rate.scale);
}

function monthlyRentCredit(rent, rate = zeroTaxRate) {
  if (rent === null) return null;
  const annualRent = rent * monthsPerYear;
  const eligibleRent = annualRent < annualRentCreditCap ? annualRent : annualRentCreditCap;
  return monthlyAmount(eligibleRent, rate);
}

export function loanPrincipal(deposit, cashAvailable) {
  if (deposit === 0n) return 0n;
  if (deposit === null || cashAvailable === null || cashAvailable < 0n) return null;
  return deposit > cashAvailable ? deposit - cashAvailable : 0n;
}

function depositFinancing(deposit, savingsRate, { cashAvailable = null, rate = null }) {
  const loanNeeded = loanPrincipal(deposit, cashAvailable);
  let investableCash = null;
  if (deposit !== null && cashAvailable !== null && cashAvailable >= 0n) {
    investableCash = cashAvailable > deposit ? cashAvailable - deposit : 0n;
  }
  const loanInterest = monthlyAmount(loanNeeded, rate);
  const investmentInterest = monthlyAmount(investableCash, savingsRate);
  return { loanNeeded, investableCash, loanInterest, investmentInterest };
}

function leaseBrokerage(deposit, rent, rate, months = defaultLeaseMonths) {
  const brokerage = brokerageFee(deposit, rent, rate);
  // An omitted rate uses the default schedule. A null rate indicates invalid input.
  const brokeragePerMonth = brokerage === null || rate === null || months === null || months <= 0n
    ? null
    : roundRatio(brokerage.fee, months);
  return { brokerage, brokeragePerMonth };
}

function monthlyNetCost({ loanInterest, investmentInterest, brokeragePerMonth }, rent = 0n, rentCredit = 0n) {
  if ([loanInterest, investmentInterest, brokeragePerMonth, rent, rentCredit].includes(null)) return null;
  return rent + loanInterest + brokeragePerMonth - investmentInterest - rentCredit;
}

export function compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const savingsRate = afterTaxSavingsRate(annualReturn, financing.withholdingRate);
  const {
    jeonseLeaseMonths = financing.leaseMonths,
    wolseLeaseMonths = financing.leaseMonths,
    jeonseBrokerageRate, wolseBrokerageRate, rentCreditRate,
  } = financing;
  const jeonse = {
    ...depositFinancing(jeonseDeposit, savingsRate, financing),
    ...leaseBrokerage(jeonseDeposit, 0n, jeonseBrokerageRate, jeonseLeaseMonths),
  };
  const wolse = {
    ...depositFinancing(wolseDeposit, savingsRate, financing),
    ...leaseBrokerage(wolseDeposit, monthlyRent, wolseBrokerageRate, wolseLeaseMonths),
    rentCredit: monthlyRentCredit(monthlyRent, rentCreditRate),
  };
  return { jeonseCost: monthlyNetCost(jeonse), wolseCost: monthlyNetCost(wolse, monthlyRent, wolse.rentCredit), jeonse, wolse };
}

function findBreakEven(lower, upper, target, costAt) {
  // Rounded costs and brokerage brackets can skip whole-won totals. Check
  // that the first amount reaching the target actually matches it.
  while (lower < upper) {
    const amount = (lower + upper) / 2n;
    if (costAt(amount) < target) lower = amount + 1n;
    else upper = amount;
  }
  return costAt(lower) === target ? { amount: lower } : { amount: null, reason: "noMatch" };
}

export function breakEvenRent(jeonseDeposit, annualReturn, wolseDeposit, financing = {}) {
  const { jeonseCost, wolseCost, wolse } = compareLeases(jeonseDeposit, annualReturn, wolseDeposit, 0n, financing);
  if (jeonseCost === null || wolseCost === null) return { amount: null, reason: "missingInputs" };
  const target = jeonseCost - wolseCost;
  if (target < 0n) return { amount: null, reason: "noMatch" };
  if (target === 0n) return { amount: 0n };

  const { rentCreditRate = zeroTaxRate, wolseBrokerageRate, wolseLeaseMonths = financing.leaseMonths } = financing;
  const maxCredit = monthlyAmount(annualRentCreditCap, rentCreditRate);
  if (maxCredit === null) return { amount: null, reason: "missingInputs" };
  const costAt = rent => monthlyNetCost({
    ...wolse, ...leaseBrokerage(wolseDeposit, rent, wolseBrokerageRate, wolseLeaseMonths),
  }, rent, monthlyRentCredit(rent, rentCreditRate));
  // At this upper bound, the rent increase covers the gap even with the maximum
  // tax credit. The brokerage charge is nondecreasing as rent rises.
  return findBreakEven(0n, target + maxCredit, jeonseCost, costAt);
}

export function breakEvenDeposit(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const { jeonseCost, wolseCost, wolse: { rentCredit } } =
    compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing);
  if (jeonseCost === null || rentCredit === null) {
    return { amount: null, reason: "missingInputs" };
  }
  if (wolseCost === jeonseCost) return { amount: wolseDeposit };

  return findBreakEvenDeposit(jeonseCost, jeonseDeposit, annualReturn, financing, {
    rent: monthlyRent, rentCredit, brokerageRate: financing.wolseBrokerageRate, leaseMonths: financing.wolseLeaseMonths,
  });
}

export function breakEvenJeonseDeposit(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const { jeonseCost, wolseCost } = compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing);
  if (wolseCost === null) return { amount: null, reason: "missingInputs" };
  if (jeonseCost === wolseCost && jeonseDeposit > 0n) return { amount: jeonseDeposit };

  return findBreakEvenDeposit(wolseCost, wolseDeposit, annualReturn, financing, {
    minimum: 1n, brokerageRate: financing.jeonseBrokerageRate, leaseMonths: financing.jeonseLeaseMonths,
  });
}

function findBreakEvenDeposit(target, fixedDeposit, annualReturn, financing, {
  minimum = 0n, rent = 0n, rentCredit = 0n, brokerageRate, leaseMonths = financing.leaseMonths,
}) {
  const { cashAvailable, rate: loanRate = null } = financing;
  const savingsRate = afterTaxSavingsRate(annualReturn, financing.withholdingRate);
  const costAt = deposit => monthlyNetCost({
    ...depositFinancing(deposit, savingsRate, financing),
    ...leaseBrokerage(deposit, rent, brokerageRate, leaseMonths),
  }, rent, rentCredit);
  const startingDeposit = cashAvailable < minimum ? minimum : cashAvailable;
  const startingCost = costAt(startingDeposit);
  if (startingCost === null || (startingCost > target && savingsRate === null && startingDeposit > minimum)) {
    return { amount: null, reason: "missingInputs" };
  }

  const lower = savingsRate === null || startingCost < target ? startingDeposit : minimum;
  let upper = startingDeposit;
  if (startingCost < target) {
    if (loanRate === null) return { amount: null, reason: "missingInputs" };
    if (loanRate.units === 0n && brokerageRate?.units === 0n) return { amount: null, reason: "noMatch" };
    // A positive loan or brokerage rate eventually raises costs to the target.
    if (fixedDeposit > upper) upper = fixedDeposit;
    while (costAt(upper) < target) upper = upper * 2n + 1n;
  }
  return findBreakEven(lower, upper, target, costAt);
}

// Residential lease limits from Article 20 and Appendix 1 of the Korean brokerage regulations.
// At both rate decreases, the previous band's won cap keeps the fee nondecreasing.
const smallLeaseThreshold = 50_000_000n;
const brokerageBands = [
  { minimum: 1_500_000_000n, maxRateTenths: 6n },
  { minimum: 1_200_000_000n, maxRateTenths: 5n },
  { minimum: 600_000_000n, maxRateTenths: 4n },
  { minimum: 100_000_000n, maxRateTenths: 3n },
  { minimum: smallLeaseThreshold, maxRateTenths: 4n, wonCap: 300_000n },
  { minimum: 0n, maxRateTenths: 5n, wonCap: 200_000n },
];

export function brokerageFee(deposit, monthlyRent = 0n, negotiatedRate = null) {
  if (deposit === null || monthlyRent === null || deposit < 0n || monthlyRent < 0n) return null;

  const amountAt100 = deposit + monthlyRent * 100n;
  const transactionAmount = amountAt100 < smallLeaseThreshold ? deposit + monthlyRent * 70n : amountAt100;
  const { maxRateTenths, wonCap = null } = brokerageBands.find(band => transactionAmount >= band.minimum);
  const rateCapped = negotiatedRate !== null && negotiatedRate.units * 10n > maxRateTenths * negotiatedRate.scale;
  const rate = negotiatedRate === null || rateCapped ? { units: maxRateTenths, scale: 10n } : negotiatedRate;

  // Drop fractional won so the whole-won amount stays within the limit.
  const fee = transactionAmount * rate.units / (100n * rate.scale);
  return { maxRateTenths, wonCap, rateCapped, fee: wonCap !== null && fee > wonCap ? wonCap : fee };
}
