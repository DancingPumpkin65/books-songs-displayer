import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  webServer: {
    command:
      "npm run build && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5186 --strictPort",
    url: "http://127.0.0.1:5186",
  },
  use: { baseURL: "http://127.0.0.1:5186" },
  projects: [
    "Desktop Chrome",
    "Nexus 5",
    "Pixel 7",
    "iPhone SE",
    "iPhone 14",
    "iPad Mini",
  ].map((name) => ({
    name,
    use: devices[name],
  })),
});
