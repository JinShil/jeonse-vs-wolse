import { compareLeases, parseDeposit, parseRate, parseWon } from "./calculator.js?v=2";

const form = document.getElementById("lease-form");
const { deposit, annualReturn, wolseDeposit, monthlyRent } = form.elements;
const depositStep = 10_000_000n;
const depositDown = form.querySelector('button[aria-controls="jeonse-deposit"][data-step="-1"]');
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
  const wolseAmount = parseWon(wolseDeposit.value);
  const rent = parseWon(monthlyRent.value);
  showError(deposit, amount === null, "Enter a deposit of at least ₩1 in whole won.");
  showError(annualReturn, savingsRate === null, "Enter a percentage of zero or more.");
  showError(wolseDeposit, wolseAmount === null, "Enter a deposit of ₩0 or more in whole won.");
  showError(monthlyRent, rent === null, "Enter monthly rent of ₩0 or more in whole won.");
  depositDown.setAttribute("aria-disabled", String(amount === null || amount <= depositStep));

  const result = compareLeases(amount, savingsRate, wolseAmount, rent);
  setText("jeonse-cost", formatWon(result.jeonseCost));
  setText("wolse-cost", formatWon(result.wolseCost));
  showBars(result.jeonseCost, result.wolseCost);
  showVerdict(result.jeonseCost, result.wolseCost);
}

function bindAmountSlider(input) {
  const slider = document.getElementById(input.id + "-slider");
  const initialMaximum = BigInt(slider.max);
  const initialStep = BigInt(slider.step);
  const ticks = initialMaximum / initialStep;
  let wonPerStep = initialStep;
  let wonPerUnit = 1n;

  function display(amount) {
    const position = amount === null ? 0n : (amount + wonPerStep / 2n) / wonPerStep;
    slider.value = String(position * wonPerStep / wonPerUnit);
    slider.style.setProperty("--progress", (100 * Number(position) / Number(ticks)) + "%");
    slider.setAttribute("aria-valuetext", amount === null ? "Choose an amount in won" : formatWon(amount));
  }

  function syncFromEntry() {
    const amount = parseWon(input.value);
    if (amount !== null) {
      // Expand the scale for larger quotes. Dragging keeps that scale fixed.
      const spans = (amount + initialMaximum - 1n) / initialMaximum;
      wonPerStep = initialStep * (spans > 1n ? spans : 1n);
    }
    const maximum = ticks * wonPerStep;
    // Native ranges use floating-point numbers. Use tick units for enormous quotes.
    wonPerUnit = maximum > BigInt(Number.MAX_SAFE_INTEGER) ? wonPerStep : 1n;
    slider.max = String(maximum / wonPerUnit);
    slider.step = String(wonPerStep / wonPerUnit);
    setText(input.id + "-maximum", formatWon(maximum));
    display(amount);
  }

  slider.addEventListener("input", () => {
    const amount = BigInt(slider.value) * wonPerUnit;
    input.value = digits.format(amount);
    display(amount);
  });
  input.addEventListener("input", syncFromEntry);
  syncFromEntry();
}

function stepDeposit(input, direction) {
  const amount = parseDeposit(input.value) ?? 0n;
  const next = amount + BigInt(direction) * depositStep;
  if (next <= 0n) return;
  input.value = document.activeElement === input ? String(next) : digits.format(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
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

for (const [input, step] of [[deposit, stepDeposit], [annualReturn, stepRate]]) {
  for (const button of form.querySelectorAll(`.stepper button[aria-controls="${input.id}"]`)) {
    button.addEventListener("click", () => step(input, button.dataset.step));
  }
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(input, event.key === "ArrowUp" ? 1 : -1);
  });
}

// Select the ungrouped amount for editing and restore digit grouping on blur.
for (const input of [deposit, wolseDeposit, monthlyRent]) {
  input.addEventListener("focus", () => {
    const amount = parseWon(input.value);
    if (amount === null) return;
    input.value = String(amount);
    input.select();
  });
  input.addEventListener("blur", () => {
    const amount = parseWon(input.value);
    if (amount !== null) input.value = digits.format(amount);
  });
}
bindAmountSlider(wolseDeposit);
bindAmountSlider(monthlyRent);
form.addEventListener("input", updateComparison);
form.addEventListener("submit", (event) => event.preventDefault());
updateComparison();
