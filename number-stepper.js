import { parseRate, parseWon } from "./calculator.js?v=12";

const zero = { units: 0n, scale: 1n };

export function formatDecimal(units, scale) {
  const whole = String(units / scale);
  if (scale === 1n) return whole;
  const places = scale.toString().length - 1;
  const fraction = (units % scale).toString().padStart(places, "0");
  return `${whole}.${fraction}`;
}

function readAmount(text) {
  const units = parseWon(text);
  return units === null ? null : { units, scale: 1n };
}

function nextStep(value, direction, { step, minimum, maximum, groupedAmount, alignToStep }) {
  const current = value ?? zero;
  const declaredScale = [step.scale, minimum.scale, maximum?.scale ?? 1n]
    .reduce((largest, scale) => scale > largest ? scale : largest);
  const scale = current.scale > declaredScale ? current.scale : declaredScale;
  const toUnits = number => number.units * (scale / number.scale);
  const units = toUnits(current);
  const increment = toUnits(step);
  const lower = toUnits(minimum);
  const upper = maximum === null ? null : toUnits(maximum);

  if (direction < 0 && (value === null || units <= lower)) return null;
  if (direction > 0 && value !== null && upper !== null && units >= upper) return null;

  // Match native number fields when a typed value falls between step increments.
  const remainder = alignToStep ? ((units - lower) % increment + increment) % increment : 0n;
  let next = remainder === 0n
    ? units + BigInt(direction) * increment
    : units - remainder + (direction > 0 ? increment : 0n);
  if (groupedAmount && next < lower) return null;
  if (next < lower) next = lower;
  if (upper !== null && next > upper) next = upper;

  const outputScale = alignToStep ? declaredScale : scale;
  return { units: next / (scale / outputScale), scale: outputScale };
}

export function mountNumberStepper(field, { template, messages, formatAmount, parseNumber = parseRate }) {
  const input = field.querySelector("input");
  const groupedAmount = input.type === "text";
  const read = groupedAmount ? readAmount : parseNumber;
  const step = parseRate(field.dataset.step ?? (input.step || "1"));
  const minimum = parseRate(field.dataset.min ?? input.min) ?? zero;
  const alignToStep = !groupedAmount && input.step !== "any";
  if (step === null || step.units === 0n) throw new TypeError("A number stepper requires a positive step.");

  function nextValue(direction) {
    if (input.disabled || input.readOnly) return null;
    return nextStep(read(input.value), direction, {
      step, minimum, maximum: parseRate(input.max), groupedAmount, alignToStep,
    });
  }

  function changeValue(direction) {
    const next = nextValue(direction);
    if (next === null) return;
    input.value = groupedAmount && input.ownerDocument.activeElement !== input
      ? formatAmount(next.units / next.scale)
      : formatDecimal(next.units, next.scale);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const controls = template.content.cloneNode(true);
  const buttons = [...controls.querySelectorAll("button")];
  for (const button of buttons) {
    const direction = Number(button.dataset.step);
    const action = direction > 0 ? "increase" : "decrease";
    button.setAttribute("aria-label", messages[action + field.dataset.stepper]);
    button.setAttribute("aria-controls", input.id);
    button.addEventListener("click", () => changeValue(direction));
  }
  field.append(controls);
  field.classList.add("stepper-field");

  function refresh() {
    for (const button of buttons) {
      button.setAttribute("aria-disabled", String(nextValue(Number(button.dataset.step)) === null));
    }
  }

  input.addEventListener("input", refresh);
  input.addEventListener("keydown", event => {
    if (event.isComposing || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    changeValue(event.key === "ArrowUp" ? 1 : -1);
  });
  refresh();
  return refresh;
}
