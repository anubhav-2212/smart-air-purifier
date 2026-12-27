export const API_BASE = import.meta.env.VITE_SAME_ORIGIN === "true"
  ? ""
  : `http://${import.meta.env.VITE_APP_HOST || "localhost"}:9000`;
