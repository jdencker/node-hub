/**
 * Read the Hub's stable `{code, detail}` error envelope off a failed request.
 * Falls back safely when the response is missing or malformed (network
 * failure, proxy error page, ...) so components never render a raw Axios
 * object.
 */
export const getApiErrorDetail = (error, fallback) => {
  const detail = error?.response?.data?.detail;
  return typeof detail === "string" && detail.length > 0 ? detail : fallback;
};

/**
 * The HTTP status of a failed request, or null when the request never got a
 * response.
 */
export const getApiErrorStatus = (error) => error?.response?.status ?? null;
