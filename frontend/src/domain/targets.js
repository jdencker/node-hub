const round = (value, digits = 2) => Number(value.toFixed(digits));
const DECIMAL_NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

const parseTargetNumber = (value) => {
  const trimmed = String(value).trim();
  if (!DECIMAL_NUMBER_PATTERN.test(trimmed)) return Number.NaN;

  return Number(trimmed);
};

export const RTD_TEMPERATURE_BOUNDS = {
  C: [-200, 850],
  F: [-328, 1562],
};

export const idealTemperatureValidationError = (value, unit) => {
  const trimmed = String(value).trim();
  if (trimmed === "") return null;

  const parsed = parseTargetNumber(trimmed);
  if (!Number.isFinite(parsed)) return "Enter a decimal number.";

  const [minimum, maximum] = RTD_TEMPERATURE_BOUNDS[unit] ?? RTD_TEMPERATURE_BOUNDS.C;
  return parsed >= minimum && parsed <= maximum
    ? null
    : idealTemperatureHelperText(unit);
};

export const idealTemperatureHelperText = (unit) => {
  const [minimum, maximum] = RTD_TEMPERATURE_BOUNDS[unit] ?? RTD_TEMPERATURE_BOUNDS.C;
  return `Must be between ${minimum}°${unit} and ${maximum}°${unit}.`;
};

export const isValidIdealTemperature = (value, unit) =>
  idealTemperatureValidationError(value, unit) === null;

export const idealPhValidationError = (value) => {
  const trimmed = String(value).trim();
  if (trimmed === "") return null;

  const ph = parseTargetNumber(trimmed);
  if (!Number.isFinite(ph)) return "Enter a decimal number.";

  return ph >= 0 && ph <= 14 ? null : "Must be between 0 and 14.";
};

export const isValidIdealPh = (value) => idealPhValidationError(value) === null;

export const toleranceValidationError = (value, maximum = Infinity) => {
  const trimmed = String(value).trim();
  if (trimmed === "") return null;

  const tolerance = parseTargetNumber(trimmed);
  if (!Number.isFinite(tolerance)) return "Enter a decimal number.";
  if (tolerance < 0) return "Must be zero or more.";
  if (tolerance > maximum) return `Must be between 0 and ${maximum}.`;

  return null;
};

export const isValidTolerance = (value, maximum = Infinity) =>
  toleranceValidationError(value, maximum) === null;

export const targetValueAsText = (value) => (value != null ? String(value) : "");

export const targetPatchValue = (value) => {
  const trimmed = String(value).trim();
  if (trimmed === "") return null;

  const parsed = parseTargetNumber(trimmed);
  if (!Number.isFinite(parsed)) {
    throw new TypeError("Target value must be a decimal number.");
  }

  return parsed;
};

export const temperatureToDisplayUnit = (celsius, unit) =>
  celsius == null || unit === "C" ? celsius : round((celsius * 9) / 5 + 32);

export const temperatureToCelsius = (value, unit) =>
  value == null || unit === "C" ? value : round(((value - 32) * 5) / 9);

export const temperatureDeltaToDisplayUnit = (celsius, unit) =>
  celsius == null || unit === "C" ? celsius : round((celsius * 9) / 5);

export const temperatureDeltaToCelsius = (value, unit) =>
  value == null || unit === "C" ? value : round((value * 5) / 9);
