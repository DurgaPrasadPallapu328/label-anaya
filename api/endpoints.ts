const base = (process.env.NEXT_PUBLIC_API_BASE_URL?.trim() || "http://localhost:5000")
  .replace(/\/+$/, "")
  .replace(/(?:\/+api)+$/, "");

export const API = {
  health: base + "/api/health",
  categories: base + "/api/categories",
  products: base + "/api/products",
};
