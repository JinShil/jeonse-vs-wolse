import {
  afterTaxSavingsRate, breakEvenDeposit, breakEvenRent, compareLeases, monthlyAmount, parseApy,
  parseDeposit, parseRate, parseTaxRate, parseWon,
} from "./calculator.js?v=12";
import { chooseLanguage, translations } from "./translations.js?v=18";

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
const {
  deposit, annualReturn, cashAvailable, loanRate, withholdingRate, rentCreditRate,
  wolseDeposit, monthlyRent, jeonseBrokerageRate, wolseBrokerageRate, jeonseLeaseMonths, wolseLeaseMonths,
} = form.elements;
const methodDetails = document.querySelector(".method");
const amountInputs = [deposit, cashAvailable, wolseDeposit, monthlyRent];
const leaseTermInputs = [jeonseLeaseMonths, wolseLeaseMonths];
const savedInputs = [...amountInputs, ...leaseTermInputs, annualReturn, loanRate, withholdingRate, rentCreditRate];
const brokerageRateInputs = [jeonseBrokerageRate, wolseBrokerageRate];
const customBrokerageRateInputs = new Set();
const storageKey = "jeonse-vs-wolse:state:v1";
const depositStep = 10_000_000n;
const rentButtonStep = 100_000n;
const depositDown = form.querySelector('button[aria-controls="jeonse-deposit"][data-step="-1"]');
const cashAvailableDown = form.querySelector('button[aria-controls="cash-available"][data-step="-1"]');
const wolseDepositDown = form.querySelector('button[aria-controls="wolse-deposit"][data-step="-1"]');
const monthlyRentDown = form.querySelector('button[aria-controls="monthly-rent"][data-step="-1"]');
const exampleSavingsRate = parseApy(annualReturn.defaultValue);
const rentSliderStep = BigInt(document.getElementById("monthly-rent-slider").step);
const calculator = document.querySelector(".calculator");
const won = new Intl.NumberFormat(locale, { style: "currency", currency: "KRW" });
const digits = new Intl.NumberFormat(locale);
let activeEdit = null;

function setText(id, text) {
  const element = document.getElementById(id);
  if (element.textContent !== text) element.textContent = text;
}

function formatWon(amount) {
  return amount === null ? "—" : won.format(amount);
}

function formatRate(units, scale = 10n) {
  const places = scale.toString().length - 1;
  const fraction = (units % scale).toString().padStart(places, "0");
  return `${units / scale}.${fraction}`;
}

function divideRoundingUp(amount, step) {
  return (amount + step - 1n) / step;
}

function rentSliderMaximum(jeonseDeposit, savingsRate) {
  const monthlyInterest = monthlyAmount(jeonseDeposit, savingsRate?.units ? savingsRate : exampleSavingsRate);
  if (monthlyInterest === null) return null;
  const steps = divideRoundingUp(2n * monthlyInterest, rentSliderStep);
  return (steps || 1n) * rentSliderStep;
}

function showError(input, invalid, message) {
  input.setAttribute("aria-invalid", String(invalid));
  setText(input.id + "-error", invalid ? message : "");
}

function readBrokerageRate(input) {
  if (input.validity.badInput) return null;
  if (!customBrokerageRateInputs.has(input) || input.value === "") return undefined;
  return parseRate(input.value);
}

function showBrokerageFee(lease, input, rate, brokerage) {
  const usesCustomRate = customBrokerageRateInputs.has(input);
  const maxRate = brokerage === null ? "" : formatRate(brokerage.maxRateTenths);
  input.max = maxRate;
  if (!usesCustomRate && input.value !== maxRate) input.value = maxRate;

  let limit = "";
  if (brokerage !== null) {
    const rateLabel = brokerage.rateCapped ? messages.brokerageRateCapped : messages.brokerageRateLimit;
    limit = rateLabel.replace("{rate}", maxRate);
    if (brokerage.wonCap !== null) {
      limit += " · " + messages.brokerageWonCap.replace("{amount}", formatWon(brokerage.wonCap));
    }
  }
  setText(input.id + "-limit", limit);
  showError(input, rate === null, messages.brokerageRateError);
  setText(`${lease}-brokerage-fee`, formatWon(rate === null ? null : (brokerage?.fee ?? null)));
}

function showVerdict(jeonseCost, wolseCost) {
  if (jeonseCost === null || wolseCost === null) {
    delete calculator.dataset.verdict;
    setText("verdict-label", messages.invalidInputs);
    setText("savings", "—");
    setText("period", "");
    return;
  }

  const difference = wolseCost - jeonseCost;
  if (difference === 0n) {
    calculator.dataset.verdict = "tie";
    setText("verdict-label", messages.tie);
    setText("savings", formatWon(0n));
    setText("period", messages.monthlyDifference);
    return;
  }

  const jeonseCheaper = difference > 0n;
  calculator.dataset.verdict = jeonseCheaper ? "jeonse" : "wolse";
  setText("verdict-label", jeonseCheaper ? messages.jeonseSaves : messages.wolseSaves);
  setText("savings", formatWon(jeonseCheaper ? difference : -difference));
  setText("period", messages.perMonth);
}

function showBars(jeonseCost, wolseCost) {
  const [jeonse, wolse] = jeonseCost === null || wolseCost === null ? [0n, 0n] : [jeonseCost, wolseCost];
  const lowerCost = jeonse < wolse ? jeonse : wolse;
  const higherCost = jeonse > wolse ? jeonse : wolse;
  const minimum = lowerCost < 0n ? lowerCost : 0n;
  const maximum = higherCost > 0n ? higherCost : 0n;
  const span = maximum - minimum;
  const percent = value => span === 0n ? "0%" : `${Number(value * 10_000n / span) / 100}%`;

  calculator.style.setProperty("--cost-zero", percent(-minimum));
  for (const [id, cost] of [["jeonse-bar", jeonse], ["wolse-bar", wolse]]) {
    const start = cost < 0n ? cost : 0n;
    const end = cost > 0n ? cost : 0n;
    const bar = document.getElementById(id);
    bar.style.marginInlineStart = percent(start - minimum);
    bar.style.width = percent(end - start);
  }
}

function readComparisonInputs() {
  return {
    amount: parseDeposit(deposit.value),
    savingsRate: parseApy(annualReturn.value),
    wolseAmount: parseWon(wolseDeposit.value),
    rent: parseWon(monthlyRent.value),
    financing: {
      cashAvailable: parseWon(cashAvailable.value),
      jeonseLeaseMonths: parseDeposit(jeonseLeaseMonths.value),
      wolseLeaseMonths: parseDeposit(wolseLeaseMonths.value),
      rate: parseRate(loanRate.value),
      withholdingRate: parseTaxRate(withholdingRate.value),
      rentCreditRate: parseTaxRate(rentCreditRate.value),
      jeonseBrokerageRate: readBrokerageRate(jeonseBrokerageRate),
      wolseBrokerageRate: readBrokerageRate(wolseBrokerageRate),
    },
  };
}

function updateComparison() {
  const { amount, savingsRate, wolseAmount, rent, financing } = readComparisonInputs();
  const { cashAvailable: availableCash, rate: borrowingRate } = financing;
  const result = compareLeases(amount, savingsRate, wolseAmount, rent, financing);
  setText("wolse-deposit-break-even-status", "");
  setText("monthly-rent-break-even-status", "");
  const loanRequired = (result.jeonse.loanNeeded ?? 0n) > 0n || (result.wolse.loanNeeded ?? 0n) > 0n;
  showError(deposit, amount === null, messages.jeonseDepositError);
  showError(annualReturn, savingsRate === null, messages.apyError);
  showError(cashAvailable, availableCash === null, messages.cashAvailableError);
  for (const input of leaseTermInputs) {
    showError(input, financing[input.name] === null, messages.leaseTermError);
  }
  showError(loanRate, loanRequired && borrowingRate === null, messages.loanRateError);
  showError(withholdingRate, financing.withholdingRate === null, messages.taxRateError);
  showError(rentCreditRate, financing.rentCreditRate === null, messages.taxRateError);
  showError(wolseDeposit, wolseAmount === null, messages.wolseDepositError);
  showError(monthlyRent, rent === null, messages.rentError);
  depositDown.setAttribute("aria-disabled", String(amount === null || amount <= depositStep));
  cashAvailableDown.setAttribute("aria-disabled", String(availableCash === null || availableCash < depositStep));
  wolseDepositDown.setAttribute("aria-disabled", String(wolseAmount === null || wolseAmount < depositStep));
  monthlyRentDown.setAttribute("aria-disabled", String(rent === null || rent < rentButtonStep));
  syncWolseDeposit(wolseAmount, amount);
  syncMonthlyRent(rent, rentSliderMaximum(amount, savingsRate));
  showBrokerageFee("jeonse", jeonseBrokerageRate, financing.jeonseBrokerageRate, result.jeonse.brokerage);
  showBrokerageFee("wolse", wolseBrokerageRate, financing.wolseBrokerageRate, result.wolse.brokerage);

  const netSavingsRate = afterTaxSavingsRate(savingsRate, financing.withholdingRate);
  setText("jeonse-monthly-return", formatWon(monthlyAmount(amount, netSavingsRate)));
  setText("jeonse-rent-credit", formatWon(0n));
  setText("wolse-rent-credit", formatWon(result.wolse.rentCredit));
  for (const [lease, financing] of [["jeonse", result.jeonse], ["wolse", result.wolse]]) {
    setText(`${lease}-loan-principal`, formatWon(financing.loanNeeded));
    setText(`${lease}-loan-interest`, formatWon(financing.loanInterest));
    setText(`${lease}-investable-cash`, formatWon(financing.investableCash));
    setText(`${lease}-investment-interest`, formatWon(financing.investmentInterest));
    setText(`${lease}-brokerage-monthly`, formatWon(financing.brokeragePerMonth));
  }
  setText("jeonse-cost", formatWon(result.jeonseCost));
  setText("wolse-cost", formatWon(result.wolseCost));
  showBars(result.jeonseCost, result.wolseCost);
  showVerdict(result.jeonseCost, result.wolseCost);
}

function applyBreakEven(input) {
  activeEdit?.input.blur();
  const { amount, savingsRate, wolseAmount, rent, financing } = readComparisonInputs();
  const adjustingDeposit = input === wolseDeposit;
  const result = adjustingDeposit
    ? breakEvenDeposit(amount, savingsRate, wolseAmount, rent, financing)
    : breakEvenRent(amount, savingsRate, wolseAmount, financing);
  if (result.amount === null) {
    const unavailable = adjustingDeposit ? messages.breakEvenDepositUnavailable : messages.breakEvenRentUnavailable;
    setText(input.id + "-break-even-status", result.reason === "missingInputs" ? messages.breakEvenInputs : unavailable);
    return;
  }
  input.value = digits.format(result.amount);
  input.dispatchEvent(new Event("input", { bubbles: true }));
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

function stepAmount(input, direction) {
  const amount = parseWon(input.value) ?? 0n;
  const step = input === monthlyRent ? rentButtonStep : depositStep;
  const next = amount + BigInt(direction) * step;
  const minimum = input === deposit ? 1n : 0n;
  if (next < minimum) return;
  input.value = document.activeElement === input ? String(next) : digits.format(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function stepRate(input, direction) {
  const rate = input === annualReturn ? parseApy(input.value) : parseRate(input.value);
  const enteredScale = rate?.scale ?? 1n;
  const scale = enteredScale === 1n ? 10n : enteredScale;
  const units = (rate?.units ?? 0n) * (scale / enteredScale);
  const next = units + BigInt(direction) * (scale / 10n);
  input.value = formatRate(next < 0n || input.value.startsWith("-") ? 0n : next, scale);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

for (const [input, step] of [
  [deposit, stepAmount],
  [annualReturn, stepRate],
  [cashAvailable, stepAmount],
  [loanRate, stepRate],
  [wolseDeposit, stepAmount],
  [monthlyRent, stepAmount],
]) {
  for (const button of form.querySelectorAll(`.stepper button[aria-controls="${input.id}"]`)) {
    button.addEventListener("click", () => step(input, button.dataset.step));
  }
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(input, event.key === "ArrowUp" ? 1 : -1);
  });
}

function formatApyInput() {
  const rate = parseApy(annualReturn.value);
  if (rate !== null) annualReturn.value = formatRate(rate.units);
}

function formatAmountInput(input) {
  const amount = parseWon(input.value);
  if (amount !== null) input.value = digits.format(amount);
}

function restoreWidgetState() {
  let state;
  try {
    state = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    return;
  }
  if (!state || typeof state !== "object" || Array.isArray(state)) return;

  for (const input of savedInputs) {
    if (typeof state[input.name] === "string") input.value = state[input.name];
  }
  const previousLeaseMonths = typeof state.leaseMonths === "string" ? parseDeposit(state.leaseMonths) : null;
  if (previousLeaseMonths !== null) {
    for (const input of leaseTermInputs) {
      if (typeof state[input.name] !== "string") input.value = String(previousLeaseMonths);
    }
  }
  if (typeof state.cashAvailable !== "string" && typeof state.loanAmount === "string") {
    const previousLoan = state.loanAmount.trim() === "" ? 0n : parseWon(state.loanAmount);
    const jeonse = parseDeposit(deposit.value) ?? 0n;
    const wolse = parseWon(wolseDeposit.value) ?? 0n;
    const largestDeposit = jeonse > wolse ? jeonse : wolse;
    if (previousLoan !== null && largestDeposit > 0n) {
      // Preserve the financing implied by the larger deposit in the previous calculator.
      cashAvailable.value = String(largestDeposit > previousLoan ? largestDeposit - previousLoan : 0n);
    }
  }
  for (const input of brokerageRateInputs) {
    if (typeof state[input.name] !== "string") continue;
    input.value = state[input.name];
    if (input.value !== "") customBrokerageRateInputs.add(input);
  }
  for (const input of amountInputs) formatAmountInput(input);
  formatApyInput();
  if (typeof state.methodOpen === "boolean") methodDetails.open = state.methodOpen;
}

function saveWidgetState() {
  const committedValue = input => activeEdit?.input === input ? activeEdit.value : input.value;
  const state = Object.fromEntries(savedInputs.map(input => [input.name, committedValue(input)]));
  for (const input of brokerageRateInputs) {
    const customRate = activeEdit?.input === input ? activeEdit.customRate : customBrokerageRateInputs.has(input);
    const value = committedValue(input);
    if (customRate && value !== "") state[input.name] = value;
  }
  state.methodOpen = methodDetails.open;
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    // The calculator can run with browser storage unavailable.
  }
}

for (const input of [...savedInputs, ...brokerageRateInputs]) {
  const isAmount = amountInputs.includes(input);
  const isBrokerageRate = brokerageRateInputs.includes(input);
  if (isBrokerageRate) input.addEventListener("input", () => customBrokerageRateInputs.add(input));

  input.addEventListener("focus", () => {
    activeEdit = { input, value: input.value, customRate: customBrokerageRateInputs.has(input) };
    if (!isAmount) return;
    const amount = parseWon(input.value);
    if (amount === null) return;
    input.value = String(amount);
    input.select();
  });

  input.addEventListener("keydown", (event) => {
    if (event.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
    if (activeEdit?.input !== input) return;
    event.preventDefault();
    if (event.key === "Escape") {
      input.value = activeEdit.value;
      if (activeEdit.customRate) customBrokerageRateInputs.add(input);
      else customBrokerageRateInputs.delete(input);
    }
    input.blur();
  });

  input.addEventListener("blur", () => {
    if (activeEdit?.input !== input) return;
    const { value, customRate } = activeEdit;
    activeEdit = null;

    if (isAmount) formatAmountInput(input);
    if (input === annualReturn) formatApyInput();
    if (isBrokerageRate && input.value === "" && !input.validity.badInput) {
      customBrokerageRateInputs.delete(input);
    }
    updateComparison();
    if (input.value !== value || customBrokerageRateInputs.has(input) !== customRate) {
      saveWidgetState();
    }
  });
}
const syncWolseDeposit = bindAmountSlider(wolseDeposit);
const syncMonthlyRent = bindAmountSlider(monthlyRent);
restoreWidgetState();
updateComparison();

form.addEventListener("input", (event) => {
  updateComparison();
  if (event.target !== activeEdit?.input) saveWidgetState();
});
for (const input of [wolseDeposit, monthlyRent]) {
  document.getElementById(input.id + "-break-even").addEventListener("click", () => applyBreakEven(input));
}
form.addEventListener("submit", (event) => event.preventDefault());
let detailsOpen = methodDetails.open;
methodDetails.addEventListener("toggle", () => {
  if (methodDetails.open === detailsOpen) return;
  detailsOpen = methodDetails.open;
  saveWidgetState();
});
