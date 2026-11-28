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

function monthlyNetCost({ loanInterest, investmentInterest }, rent = 0n, rentCredit = 0n) {
  if (loanInterest === null || investmentInterest === null || rent === null || rentCredit === null) return null;
  return rent + loanInterest - investmentInterest - rentCredit;
}

export function compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const savingsRate = afterTaxSavingsRate(annualReturn, financing.withholdingRate);
  const jeonse = depositFinancing(jeonseDeposit, savingsRate, financing);
  const wolse = depositFinancing(wolseDeposit, savingsRate, financing);
  wolse.rentCredit = monthlyRentCredit(monthlyRent, financing.rentCreditRate);
  return { jeonseCost: monthlyNetCost(jeonse), wolseCost: monthlyNetCost(wolse, monthlyRent, wolse.rentCredit), jeonse, wolse };
}

export function breakEvenRent(jeonseDeposit, annualReturn, wolseDeposit, financing = {}) {
  const { jeonseCost, wolseCost } = compareLeases(jeonseDeposit, annualReturn, wolseDeposit, 0n, financing);
  if (jeonseCost === null || wolseCost === null) return { amount: null, reason: "missingInputs" };
  const target = jeonseCost - wolseCost;
  if (target < 0n) return { amount: null, reason: "noMatch" };
  if (target === 0n) return { amount: 0n };

  const { rentCreditRate = zeroTaxRate } = financing;
  const maxCredit = monthlyAmount(annualRentCreditCap, rentCreditRate);
  if (maxCredit === null) return { amount: null, reason: "missingInputs" };
  let lower = target;
  let upper = target + maxCredit;
  // Net rent increases by at most one won per won of rent for credit rates from 0% to 100%.
  while (lower < upper) {
    const rent = (lower + upper) / 2n;
    if (rent - monthlyRentCredit(rent, rentCreditRate) < target) lower = rent + 1n;
    else upper = rent;
  }
  return { amount: lower };
}

export function breakEvenDeposit(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const { jeonseCost, wolseCost, wolse: { rentCredit } } =
    compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing);
  if (jeonseCost === null || monthlyRent === null || rentCredit === null) return { amount: null, reason: "missingInputs" };
  if (wolseCost === jeonseCost) return { amount: wolseDeposit };

  const { cashAvailable, rate: loanRate = null } = financing;
  const savingsRate = afterTaxSavingsRate(annualReturn, financing.withholdingRate);
  const target = jeonseCost - monthlyRent + rentCredit;
  let amount = cashAvailable;
  if (target !== 0n) {
    const investing = target < 0n;
    if (investing && cashAvailable === 0n) return { amount: null, reason: "noMatch" };
    const rate = investing ? savingsRate : loanRate;
    if (rate === null) return { amount: null, reason: "missingInputs" };
    if (rate.units === 0n) return { amount: null, reason: "noMatch" };
    const interest = investing ? -target : target;
    const principal = roundRatio(interest * monthlyPercentDenominator * rate.scale, rate.units);
    amount = investing ? cashAvailable - principal : cashAvailable + principal;
  }

  if (amount < 0n) amount = 0n;
  // With nonnegative rent, an attainable match can be found at or below the Jeonse deposit.
  if (amount > jeonseDeposit) amount = jeonseDeposit;
  // Verify the candidate using the same whole-won totals as the comparison.
  const cost = monthlyNetCost(depositFinancing(amount, savingsRate, financing), monthlyRent, rentCredit);
  return cost === jeonseCost ? { amount } : { amount: null, reason: "noMatch" };
}

// Residential lease limits from Article 20 and Appendix 1 of the Korean brokerage regulations.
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
