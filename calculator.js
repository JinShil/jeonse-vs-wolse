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

export function monthlyAmount(principal, rate) {
  if (principal === null || rate === null) return null;
  return roundRatio(principal * rate.units, 1200n * rate.scale);
}

export function loanPrincipal(deposit, cashAvailable) {
  if (deposit === 0n) return 0n;
  if (deposit === null || cashAvailable === null || cashAvailable < 0n) return null;
  return deposit > cashAvailable ? deposit - cashAvailable : 0n;
}

function monthlyDepositCost(deposit, savingsRate, { cashAvailable = deposit, rate = null }) {
  const principal = loanPrincipal(deposit, cashAvailable);
  if (principal === 0n) return monthlyAmount(deposit, savingsRate);
  if (principal === null || rate === null) return null;

  const cash = deposit - principal;
  if (cash === 0n) return monthlyAmount(principal, rate);
  if (savingsRate === null) return null;

  // Put the two interest amounts over a common denominator and round their sum once.
  const cashInterest = cash * savingsRate.units * rate.scale;
  const loanInterest = principal * rate.units * savingsRate.scale;
  return roundRatio(cashInterest + loanInterest, 1200n * savingsRate.scale * rate.scale);
}

export function compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, financing = {}) {
  const jeonseCost = monthlyDepositCost(jeonseDeposit, annualReturn, financing);
  const wolseDepositCost = monthlyDepositCost(wolseDeposit, annualReturn, financing);
  const wolseCost = wolseDepositCost === null || monthlyRent === null ? null : wolseDepositCost + monthlyRent;
  return { jeonseCost, wolseCost };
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
