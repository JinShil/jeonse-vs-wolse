import { compareLeases, monthlyAmount, parseApy, parseDeposit, parseWon } from "./calculator.js?v=3";
import { chooseLanguage, translations } from "./translations.js?v=1";

const language = chooseLanguage(navigator.language || navigator.languages?.[0]);
const messages = translations[language];
const locale = language === "ko" ? "ko-KR" : "en-US";
document.documentElement.lang = language;

for (const element of document.querySelectorAll("[data-i18n]")) {
  const message = messages[element.dataset.i18n];
  const attribute = element.dataset.i18nAttribute;
  if (attribute) {
    element.setAttribute(attribute, message);
  } else {
    element.textContent = message;
  }
}

const form = document.getElementById("lease-form");
const { deposit, annualReturn, wolseDeposit, monthlyRent } = form.elements;
const depositStep = 10_000_000n;
const depositDown = form.querySelector('button[aria-controls="jeonse-deposit"][data-step="-1"]');
const wolseDepositDown = form.querySelector('button[aria-controls="wolse-deposit"][data-step="-1"]');
const exampleSavingsRate = parseApy(annualReturn.defaultValue);
const rentStep = BigInt(document.getElementById("monthly-rent-slider").step);
const calculator = document.querySelector(".calculator");
const palette = getComputedStyle(calculator);
const jeonseColor = palette.getPropertyValue("--jeonse-rgb").split(",").map(Number);
const wolseColor = palette.getPropertyValue("--wolse-rgb").split(",").map(Number);
const won = new Intl.NumberFormat(locale, { style: "currency", currency: "KRW" });
const digits = new Intl.NumberFormat(locale);

function setText(id, text) {
  const element = document.getElementById(id);
  if (element.textContent !== text) element.textContent = text;
}

function formatWon(amount) {
  return amount === null ? "—" : won.format(amount);
}

function formatApy(tenths) {
  return `${tenths / 10n}.${tenths % 10n}`;
}

function divideRoundingUp(amount, step) {
  return (amount + step - 1n) / step;
}

function rentSliderMaximum(jeonseDeposit, savingsRate) {
  const monthlyInterest = monthlyAmount(jeonseDeposit, savingsRate?.units ? savingsRate : exampleSavingsRate);
  if (monthlyInterest === null) return null;
  const steps = divideRoundingUp(2n * monthlyInterest, rentStep);
  return (steps || 1n) * rentStep;
}

function showError(input, invalid, message) {
  input.setAttribute("aria-invalid", String(invalid));
  setText(input.id + "-error", invalid ? message : "");
}

function showVerdict(jeonseCost, wolseCost) {
  if (jeonseCost === null || wolseCost === null) {
    calculator.style.removeProperty("--indicator-color");
    setText("verdict-label", messages.invalidInputs);
    setText("savings", "—");
    setText("period", "");
    return;
  }

  const difference = wolseCost - jeonseCost;
  const higherCost = difference > 0n ? wolseCost : jeonseCost;
  const relativeSaving = higherCost === 0n ? 0 : Number(difference * 10000n / higherCost) / 10000;
  // Make modest savings more visible while keeping the exact midpoint at a tie.
  const colorBias = Math.sign(relativeSaving) * Math.sqrt(Math.abs(relativeSaving));
  const jeonseWeight = (1 + colorBias) / 2;
  const channels = jeonseColor.map((jeonse, i) =>
    Math.round(wolseColor[i] + (jeonse - wolseColor[i]) * jeonseWeight));
  calculator.style.setProperty("--indicator-color", "rgb(" + channels.join(", ") + ")");

  if (difference === 0n) {
    setText("verdict-label", messages.tie);
    setText("savings", formatWon(0n));
    setText("period", messages.monthlyDifference);
    return;
  }

  setText("verdict-label", difference > 0n ? messages.jeonseSaves : messages.wolseSaves);
  setText("savings", formatWon(difference > 0n ? difference : -difference));
  setText("period", messages.perMonth);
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
  const savingsRate = parseApy(annualReturn.value);
  const wolseAmount = parseWon(wolseDeposit.value);
  const rent = parseWon(monthlyRent.value);
  showError(deposit, amount === null, messages.jeonseDepositError);
  showError(annualReturn, savingsRate === null, messages.apyError);
  showError(wolseDeposit, wolseAmount === null, messages.wolseDepositError);
  showError(monthlyRent, rent === null, messages.rentError);
  depositDown.setAttribute("aria-disabled", String(amount === null || amount <= depositStep));
  wolseDepositDown.setAttribute("aria-disabled", String(wolseAmount === null || wolseAmount < depositStep));
  syncWolseDeposit(wolseAmount, amount);
  syncMonthlyRent(rent, rentSliderMaximum(amount, savingsRate));

  const result = compareLeases(amount, savingsRate, wolseAmount, rent);
  setText("jeonse-cost", formatWon(result.jeonseCost));
  setText("wolse-cost", formatWon(result.wolseCost));
  showBars(result.jeonseCost, result.wolseCost);
  showVerdict(result.jeonseCost, result.wolseCost);
}

function bindAmountSlider(input) {
  const slider = document.getElementById(input.id + "-slider");
  const initialStep = BigInt(slider.step);
  const defaultSpan = 300n * initialStep;
  let maximum = 0n;
  let wonPerUnit = 1n;

  function selectedAmount() {
    const amount = BigInt(slider.value) * wonPerUnit;
    return amount > maximum ? maximum : amount;
  }

  slider.addEventListener("input", () => {
    input.value = digits.format(selectedAmount());
  });

  return (amount, limit) => {
    maximum = limit ?? 0n;
    const largeRange = maximum > BigInt(Number.MAX_SAFE_INTEGER);
    const step = largeRange ? divideRoundingUp(maximum, defaultSpan) * initialStep : initialStep;
    // Using step numbers allows a shorter final step so the slider reaches the exact limit.
    wonPerUnit = largeRange || maximum % step !== 0n ? step : 1n;
    const maxPosition = divideRoundingUp(maximum, wonPerUnit);
    slider.disabled = limit === null;
    slider.max = String(maxPosition);
    slider.step = String(step / wonPerUnit);

    const entry = amount ?? 0n;
    const withinRange = entry > maximum ? maximum : entry;
    const lower = withinRange - withinRange % step;
    const next = lower + step;
    const upper = next > maximum ? maximum : next;
    const nearest = withinRange - lower < upper - withinRange ? lower : upper;
    const position = divideRoundingUp(nearest, wonPerUnit);
    slider.value = String(position);
    const progress = maxPosition === 0n ? 0 : Number(10000n * position / maxPosition) / 100;
    slider.style.setProperty("--progress", progress + "%");
    slider.setAttribute("aria-valuetext", limit === null ? messages.sliderDepositRequired : formatWon(nearest));
    setText(input.id + "-maximum", formatWon(limit));
  };
}

function stepDeposit(input, direction) {
  const amount = parseWon(input.value) ?? 0n;
  const next = amount + BigInt(direction) * depositStep;
  const minimum = input === deposit ? 1n : 0n;
  if (next < minimum) return;
  input.value = document.activeElement === input ? String(next) : digits.format(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function stepRate(input, direction) {
  const tenths = parseApy(input.value)?.units ?? 0n;
  const next = tenths + BigInt(direction);
  input.value = formatApy(next < 0n || input.value.startsWith("-") ? 0n : next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

for (const [input, step] of [[deposit, stepDeposit], [annualReturn, stepRate], [wolseDeposit, stepDeposit]]) {
  for (const button of form.querySelectorAll(`.stepper button[aria-controls="${input.id}"]`)) {
    button.addEventListener("click", () => step(input, button.dataset.step));
  }
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(input, event.key === "ArrowUp" ? 1 : -1);
  });
}

annualReturn.addEventListener("blur", () => {
  const rate = parseApy(annualReturn.value);
  if (rate !== null) annualReturn.value = formatApy(rate.units);
});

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
const syncWolseDeposit = bindAmountSlider(wolseDeposit);
const syncMonthlyRent = bindAmountSlider(monthlyRent);
form.addEventListener("input", updateComparison);
form.addEventListener("submit", (event) => event.preventDefault());
updateComparison();
