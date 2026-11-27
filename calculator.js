export function parseDeposit(text) {
  const value = text.trim().replace(/^₩\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return null;

  const amount = BigInt(value.replaceAll(",", ""));
  return amount > 0n ? amount : null;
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

export function monthlyAmount(principal, rate) {
  if (principal === null || rate === null) return null;
  return roundRatio(principal * rate.units, 1200n * rate.scale);
}

export function compareLeases(deposit, annualReturn, conversionRate, depositShare) {
  const wolseDeposit = deposit === null ? null : roundRatio(deposit * BigInt(depositShare), 100n);
  const convertedDeposit = deposit === null ? null : deposit - wolseDeposit;
  const monthlyRent = monthlyAmount(convertedDeposit, conversionRate);
  const jeonseCost = monthlyAmount(deposit, annualReturn);
  let wolseCost = null;

  if (monthlyRent !== null && jeonseCost !== null) {
    // Give interest and rent a common denominator so their sum is rounded only once.
    const interest = wolseDeposit * annualReturn.units * conversionRate.scale;
    const rent = convertedDeposit * conversionRate.units * annualReturn.scale;
    const divisor = 1200n * annualReturn.scale * conversionRate.scale;
    wolseCost = roundRatio(interest + rent, divisor);
  }

  return { wolseDeposit, monthlyRent, jeonseCost, wolseCost };
}
