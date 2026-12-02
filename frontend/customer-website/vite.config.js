import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    // If another project instance still owns 3000, Vite picks the next free
    // port instead of exiting with the duplicate-server error.
    strictPort: false,
    proxy: {
      "/api": { target: "http://127.0.0.1:4000" },
      "/ondc": { target: "http://127.0.0.1:4000" },
      "/ondc-site-verification.html": { target: "http://127.0.0.1:4000" },
    },
  },
});
