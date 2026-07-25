import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

let storedValues = {};

Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (key) => storedValues[key] ?? null,
    setItem: (key, value) => {
      storedValues[key] = String(value);
    },
    removeItem: (key) => {
      delete storedValues[key];
    },
    clear: () => {
      storedValues = {};
    },
  },
});

afterEach(() => {
  cleanup();
});
