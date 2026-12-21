const BASE_URL = process.env.BACKEND_API_URL?.trim().replace(/\/+$/, "");

export const API = {
  categories: BASE_URL ? `${BASE_URL}/categories` : "",
};
