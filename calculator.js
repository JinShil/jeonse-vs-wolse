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

export function compareLeases(jeonseDeposit, annualReturn, wolseDeposit, monthlyRent) {
  const jeonseCost = monthlyAmount(jeonseDeposit, annualReturn);
  const wolseInterest = monthlyAmount(wolseDeposit, annualReturn);
  const wolseCost = wolseInterest === null || monthlyRent === null ? null : wolseInterest + monthlyRent;
  return { jeonseCost, wolseCost };
}
