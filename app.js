import { compareLeases, monthlyAmount, parseDeposit, parseRate } from "./calculator.js";

const form = document.getElementById("lease-form");
const { deposit, annualReturn, conversionRate, share } = form.elements;
const calculator = document.querySelector(".calculator");
const palette = getComputedStyle(calculator);
const jeonseColor = palette.getPropertyValue("--jeonse-rgb").split(",").map(Number);
const wolseColor = palette.getPropertyValue("--wolse-rgb").split(",").map(Number);
const won = new Intl.NumberFormat("en-US", { style: "currency", currency: "KRW" });
const digits = new Intl.NumberFormat("en-US");

function setText(id, text) {
  const element = document.getElementById(id);
  if (element.textContent !== text) element.textContent = text;
}

function formatWon(amount) {
  return amount === null ? "—" : won.format(amount);
}

function showError(input, invalid, message) {
  input.setAttribute("aria-invalid", String(invalid));
  setText(input.id + "-error", invalid ? message : "");
}

function showVerdict(jeonseCost, wolseCost) {
  if (jeonseCost === null || wolseCost === null) {
    calculator.style.removeProperty("--indicator-color");
    setText("verdict-label", "Check the highlighted inputs.");
    setText("savings", "—");
    setText("period", "");
    return;
  }

  const difference = wolseCost - jeonseCost;
  const higherCost = difference > 0n ? wolseCost : jeonseCost;
  // A tie gives each color half the weight. A free option gets its full color.
  const relativeSaving = higherCost === 0n ? 0 : Number(difference * 10000n / higherCost) / 10000;
  const jeonseWeight = (1 + relativeSaving) / 2;
  const channels = jeonseColor.map((jeonse, i) =>
    Math.round(wolseColor[i] + (jeonse - wolseColor[i]) * jeonseWeight));
  calculator.style.setProperty("--indicator-color", "rgb(" + channels.join(", ") + ")");

  if (difference === 0n) {
    setText("verdict-label", "Both options cost the same.");
    setText("savings", formatWon(0n));
    setText("period", "difference per month");
    return;
  }

  setText("verdict-label", difference > 0n ? "전세 saves" : "월세 saves");
  setText("savings", formatWon(difference > 0n ? difference : -difference));
  setText("period", "per month");
}

function showBars(jeonseCost, wolseCost) {
  // The longer bar sets the scale for both options.
  let maximum = 0n;
  if (jeonseCost !== null && wolseCost !== null) {
    maximum = jeonseCost > wolseCost ? jeonseCost : wolseCost;
  }
  for (const [id, cost] of [["jeonse-bar", jeonseCost], ["wolse-bar", wolseCost]]) {
    const percentage = maximum === 0n ? 0 : Number(cost * 10000n / maximum) / 100;
    document.getElementById(id).style.width = percentage + "%";
  }
}

function updateComparison() {
  const amount = parseDeposit(deposit.value);
  const savingsRate = parseRate(annualReturn.value);
  const rentRate = parseRate(conversionRate.value);
  showError(deposit, amount === null, "Enter a deposit of at least ₩1 in whole won.");
  showError(annualReturn, savingsRate === null, "Enter a percentage of zero or more.");
  showError(conversionRate, rentRate === null, "Enter a percentage of zero or more.");

  const rentPerTenMillion = monthlyAmount(10_000_000n, rentRate);
  const conversionNote = rentPerTenMillion === null ? ""
    : "For every ₩10,000,000 less in deposit, monthly rent rises by " + formatWon(rentPerTenMillion) + ".";
  setText("conversion-note", conversionNote);

  const result = compareLeases(amount, savingsRate, rentRate, share.value);
  const shareText = share.value + "%";
  share.style.setProperty("--share", shareText);
  const shareDescription = shareText + " of the 전세 deposit";
  share.setAttribute("aria-valuetext", result.wolseDeposit === null
    ? shareDescription : shareDescription + ", " + formatWon(result.wolseDeposit));
  setText("share-value", shareText);
  setText("wolse-deposit", formatWon(result.wolseDeposit));
  setText("monthly-rent", formatWon(result.monthlyRent));
  setText("jeonse-cost", formatWon(result.jeonseCost));
  setText("wolse-cost", formatWon(result.wolseCost));
  showBars(result.jeonseCost, result.wolseCost);
  showVerdict(result.jeonseCost, result.wolseCost);
}

function stepRate(input, direction) {
  const value = parseRate(input.value) === null ? "0" : input.value;
  // A one-point step changes only the whole part, even for a rate like 4.125%.
  const [whole, fraction] = value.split(".");
  const next = BigInt(whole || "0") + BigInt(direction);
  const suffix = fraction ? "." + fraction : "";
  input.value = next < 0n || input.value.startsWith("-") ? "0" : String(next) + suffix;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

for (const button of form.querySelectorAll(".rate-stepper button")) {
  const input = document.getElementById(button.getAttribute("aria-controls"));
  button.addEventListener("click", () => stepRate(input, button.dataset.step));
}
for (const input of [annualReturn, conversionRate]) {
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    stepRate(input, event.key === "ArrowUp" ? 1 : -1);
  });
}

// Keep the editing caret stable while typing, then group the digits for reading.
deposit.addEventListener("focus", () => {
  const amount = parseDeposit(deposit.value);
  if (amount !== null) deposit.value = amount.toString();
});
deposit.addEventListener("blur", () => {
  const amount = parseDeposit(deposit.value);
  if (amount !== null) deposit.value = digits.format(amount);
});
form.addEventListener("input", updateComparison);
form.addEventListener("submit", (event) => event.preventDefault());
updateComparison();
