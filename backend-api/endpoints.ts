function apiBase(value?: string) {
  return (value?.trim() || "http://localhost:5000")
    .replace(/\/+$/, "")
    .replace(/(?:\/+api)+$/, "");
}

const base = apiBase(process.env.NEXT_PUBLIC_API_BASE_URL);

export const API = {
  auth: base + "/api/auth",
  health: base + "/api/health",
  categories: base + "/api/categories",
  products: base + "/api/products",
};

// Read server-only auth configuration per request. NEXT_PUBLIC_* values are
// frozen during next build and may still point at a catalog-only deployment.
export function getAuthApiBaseUrl() {
  const configured = process.env.AUTH_API_BASE_URL?.trim();
  return configured ? apiBase(configured) + "/api/auth" : API.auth;
}

export function getUsersApiBaseUrl() {
  const configured = process.env.AUTH_API_BASE_URL?.trim();
  return configured ? apiBase(configured) + "/api/users" : apiBase(process.env.NEXT_PUBLIC_API_BASE_URL) + "/api/users";
}
