import { CART_STORAGE_KEY } from "./cart/storage";

export const WISHLIST_STORAGE_KEY = "label-anaya:wishlist:v1";
const registrationKey = (key: string) => key + ":registration-owner";

// Registration returns the new customer ID but does not start a session.
// Only a successful registration can authorize the following sign-in to import.
export function rememberRegistration(id: string) {
  for (const key of [CART_STORAGE_KEY, WISHLIST_STORAGE_KEY]) {
    try {
      localStorage.removeItem(registrationKey(key));
      if (localStorage.getItem(key)) localStorage.setItem(registrationKey(key), id);
    } catch { /* Without storage, sign-in loads only the server state. */ }
  }
}

export function canTransfer(key: string, id: string) {
  try { return localStorage.getItem(registrationKey(key)) === id; }
  catch { return false; }
}

export function discardGuest(key: string) {
  try {
    localStorage.removeItem(registrationKey(key));
    localStorage.removeItem(key);
    if (key === WISHLIST_STORAGE_KEY) localStorage.removeItem(key + ":merge-owner");
    return true;
  } catch { return false; }
}
