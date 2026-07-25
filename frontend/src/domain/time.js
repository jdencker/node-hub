export const MIN_HISTORY_HOURS = 1;
export const MAX_HISTORY_HOURS = 24 * 365;

export const isValidHistoryHours = (value) => {
  const hours = Number(value);

  return (
    Number.isInteger(hours) && hours >= MIN_HISTORY_HOURS && hours <= MAX_HISTORY_HOURS
  );
};

export const formatHistoryHours = (value) => {
  if (!isValidHistoryHours(value)) return "";

  const hours = Number(value);
  if (hours < 24 || hours % 24 !== 0) {
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }

  const days = hours / 24;
  return `${hours} hours (${days} day${days === 1 ? "" : "s"})`;
};

export const formatBucketMinutes = (minutes) => {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours}-hour averages`;
  }

  return `${minutes}-minute averages`;
};
