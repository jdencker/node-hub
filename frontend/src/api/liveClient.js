import axios from "axios";

export const api = axios.create({
  // nginx and Vite proxy /api to the backend, keeping browser traffic same-origin.
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api",
  headers: {
    "Content-Type": "application/json",
    "X-App-Client": import.meta.env.VITE_APP_CLIENT_HEADER ?? "sensor-hub",
  },
});
