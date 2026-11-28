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

export function loanPrincipal(deposit, limit) {
  if (deposit === 0n || limit === 0n) return 0n;
  if (deposit === null || limit === null || limit < 0n) return null;
  return limit > deposit ? deposit : limit;
}

function monthlyDepositCost(deposit, savingsRate, { amount = 0n, rate = null }) {
  const principal = loanPrincipal(deposit, amount);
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

export function compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent, loan = {}) {
  const jeonseCost = monthlyDepositCost(jeonseDeposit, annualReturn, loan);
  const wolseDepositCost = monthlyDepositCost(wolseDeposit, annualReturn, loan);
  const wolseCost = wolseDepositCost === null || monthlyRent === null ? null : wolseDepositCost + monthlyRent;
  return { jeonseCost, wolseCost };
}
