import { isValidPhoneNumber } from "libphonenumber-js";
import type { AuthFields, FieldErrors } from "./types";

export const passwordError = "Use 8 to 50 characters with at least one letter, one digit and one special character, without spaces.";
export function validResetToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function validPassword(value: string) {
  return /^(?=.*\p{L})(?=.*\p{Nd})(?=.*[\p{P}\p{S}])[\p{L}\p{Nd}\p{P}\p{S}]{8,50}$/u.test(value);
}

function existingPassword(value: string) {
  return value.length >= 8 && value.length <= 128 && !/\s/.test(value);
}

export function validateAuth(action: string, input: Record<string, unknown>) {
  const data: AuthFields = {};
  const errors: FieldErrors = {};
  const value = (key: string) => typeof input[key] === "string" ? input[key] as string : "";
  if (["login", "register", "forgot-password", "verify-reset-otp"].includes(action)) {
    data.email = value("email").trim().toLowerCase();
    if (data.email.length > 254 || !/^[a-z\d.!#$%&'*+\/=?^_`{|}~-]+@[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)+$/i.test(data.email)) errors.email = "Enter a valid email address.";
  }
  if (action === "register") {
    data.firstName = value("firstName").trim();
    if (!data.firstName || data.firstName.length > 80) errors.firstName = "Enter a first name of up to 80 characters.";
    const lastName = value("lastName").trim();
    if (lastName.length > 80) errors.lastName = "Use up to 80 characters.";
    if (lastName) data.lastName = lastName;
    const phone = value("phone").trim();
    if (phone && (!/^\+[1-9]\d{7,14}$/.test(phone) || !isValidPhoneNumber(phone))) {
      errors.phone = "Enter a valid phone number for the selected country.";
    }
    if (phone) data.phone = phone;
  }
  for (const key of action === "change-password" ? ["currentPassword", "newPassword"] : action === "reset-password" ? ["newPassword"] : ["login", "register"].includes(action) ? ["password"] : []) {
    data[key] = value(key); // Passwords are deliberately never trimmed.
    if (action === "login" || key === "currentPassword") {
      if (!existingPassword(data[key])) errors[key] = "Enter your password without spaces.";
    } else if (!validPassword(data[key])) errors[key] = passwordError;
  }
  if (["register", "change-password", "reset-password"].includes(action) && "confirmPassword" in input && value("confirmPassword") !== (data.newPassword ?? data.password)) errors.confirmPassword = "Passwords do not match.";
  if (action === "register" && "confirmPassword" in input && !value("confirmPassword")) errors.confirmPassword = "Confirm your password.";
  if (action === "change-password" && data.currentPassword === data.newPassword) errors.newPassword = "Choose a different new password.";
  if (action === "verify-reset-otp" || action === "verify-email-otp") {
    data.otp = value("otp");
    if (!/^\d{6}$/.test(data.otp)) errors.otp = "Enter the six-digit code.";
  }
  if (action === "reset-password") {
    data.token = value("token");
    if (!validResetToken(data.token)) errors.token = "Please request a new OTP.";
  }
  if (action === "verify-email") {
    data.token = value("token");
    if (!/^[a-f0-9]{64}$/.test(data.token)) errors.token = "This link is missing or invalid. Request a new link.";
  }
  return { data, errors };
}

export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const decoded = decodeURIComponent(value);
    if (/[\\\u0000-\u0020\u007f]/.test(decoded) || decoded.startsWith("//")) return "/";
    const path = new URL(value, "https://store.invalid");
    if (path.pathname.startsWith("//")) return "/";
    if (/^\/(?:api|login|register|forgot-password|reset-password|verify-email)(?:\/|$)/.test(path.pathname)) return "/";
    return path.pathname + path.search + path.hash;
  } catch { return "/"; }
}
