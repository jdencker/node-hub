export const formatMeasurementUnit = (unit) => {
  if (unit === "C" || unit === "F") {
    return `°${unit}`;
  }

  if (unit === "PH") {
    return "pH";
  }

  return unit ?? "";
};

export const formatMeasurement = (value, unit) => {
  if (value == null) {
    return "—";
  }

  const formattedUnit = formatMeasurementUnit(unit);
  return formattedUnit ? `${value} ${formattedUnit}` : String(value);
};

export const formatEnabled = (value) => {
  if (value == null) {
    return "Not applicable";
  }

  return value ? "On" : "Off";
};
