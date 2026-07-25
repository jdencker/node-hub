/**
 * Hub node addresses are deliberately IPv4:port, matching backend validation.
 * Empty means the node is intentionally unconfigured.
 */
export const nodeAddressValidationError = (value) => {
  const trimmed = value.trim();
  if (trimmed === "") return null;

  const separatorIndex = trimmed.lastIndexOf(":");
  if (separatorIndex <= 0 || trimmed.indexOf(":") !== separatorIndex) {
    return "Use IPv4:port, e.g. 10.0.0.50:8000.";
  }

  const host = trimmed.slice(0, separatorIndex);
  const portText = trimmed.slice(separatorIndex + 1);
  const octets = host.split(".");

  if (
    octets.length !== 4 ||
    octets.some(
      (octet) => !/^\d+$/.test(octet) || (octet.length > 1 && octet.startsWith("0")),
    )
  ) {
    return "Host must be a valid IPv4 address, e.g. 10.0.0.50.";
  }

  if (octets.some((octet) => Number(octet) > 255)) {
    return "Each IPv4 octet must be between 0 and 255.";
  }

  if (portText === "") {
    return "Port is required after the colon.";
  }
  if (!/^\d+$/.test(portText)) {
    return "Port must be a whole number.";
  }

  const port = Number(portText);
  if (port < 1 || port > 65535) {
    return "Port must be between 1 and 65535.";
  }

  return null;
};

export const isValidNodeAddress = (value) => nodeAddressValidationError(value) === null;
