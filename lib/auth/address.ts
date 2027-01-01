import type { Address, AddressCreate, AddressPatch, AddressType, FieldErrors } from "./types";
import { checkDelivery } from "../delivery";

const createKeys = ["addressType", "recipientName", "phone", "addressLine1", "addressLine2", "landmark", "city", "state", "postalCode", "country", "isDefault"] as const;
const patchKeys = ["addressType", "recipientName", "phone", "addressLine1", "addressLine2", "landmark", "city", "state", "postalCode"] as const;
const phonePattern = /^\+[1-9]\d{7,14}$/;
const pinPattern = /^[1-9]\d{5}$/;
export function deliveryPinError(pin: string) {
  if (!pinPattern.test(pin)) return "Enter a six-digit PIN code.";
  if (checkDelivery(pin).status !== "available") return "Delivery is unavailable for this PIN code. Enter a valid delivery PIN code.";
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const types: AddressType[] = ["home", "work", "other"];

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

function optionalText(value: unknown, max: number, field: string, errors: FieldErrors) {
  if (value === null || value === undefined) return null;
  const raw = text(value);
  if (raw === null) { errors[field] = `Use up to ${max} characters.`; return null; }
  const trimmed = raw.trim();
  if (trimmed.length > max) { errors[field] = `Use up to ${max} characters.`; return null; }
  return trimmed || null;
}

function requiredText(value: unknown, max: number, empty: string, field: string, errors: FieldErrors) {
  const raw = text(value)?.trim() ?? "";
  if (!raw || raw.length > max) { errors[field] = empty; return ""; }
  return raw;
}

function readType(value: unknown, fallback: AddressType | undefined, errors: FieldErrors) {
  if (value === undefined) return fallback;
  const raw = text(value)?.trim().toLowerCase() ?? "";
  if (!types.includes(raw as AddressType)) { errors.addressType = "Choose home, work, or other."; return fallback ?? "home"; }
  return raw as AddressType;
}

function unknownKeys(input: Record<string, unknown>, allowed: readonly string[]) {
  return Object.keys(input).some(key => !allowed.includes(key));
}

export function validateAddressCreate(input: Record<string, unknown>): { data: AddressCreate | null; errors: FieldErrors } {
  const errors: FieldErrors = {};
  if (unknownKeys(input, createKeys)) return { data: null, errors: { form: "Provide only the address fields." } };
  const addressType = readType(input.addressType, "home", errors) ?? "home";
  const recipientName = requiredText(input.recipientName, 120, "Enter a recipient name of up to 120 characters.", "recipientName", errors);
  const phone = text(input.phone)?.trim() ?? "";
  if (!phonePattern.test(phone)) errors.phone = "Use an international number, for example +14155552671.";
  const addressLine1 = requiredText(input.addressLine1, 200, "Enter address line 1 of up to 200 characters.", "addressLine1", errors);
  const addressLine2 = optionalText(input.addressLine2, 200, "addressLine2", errors);
  const landmark = optionalText(input.landmark, 150, "landmark", errors);
  const city = requiredText(input.city, 100, "Enter a city of up to 100 characters.", "city", errors);
  const state = requiredText(input.state, 100, "Enter a state of up to 100 characters.", "state", errors);
  const postalCode = text(input.postalCode)?.trim() ?? "";
  const pinError = deliveryPinError(postalCode);
  if (pinError) errors.postalCode = pinError;
  else {
    const result = checkDelivery(postalCode);
    if (result.status === "available" && !result.areas.some(area => area.district === city && area.state === state)) {
      errors.postalCode = "Select a district and state listed for this PIN code.";
    }
  }
  if ("country" in input && input.country !== "IN" && text(input.country)?.trim().toUpperCase() !== "IN") errors.country = "Use India as the country.";
  if ("isDefault" in input && typeof input.isDefault !== "boolean") errors.isDefault = "Choose whether this is the default address.";
  if (Object.keys(errors).length) return { data: null, errors };
  const data: AddressCreate = { addressType, recipientName, phone, addressLine1, addressLine2, landmark, city, state, postalCode, country: "IN" };
  if (input.isDefault === true) data.isDefault = true;
  return { data, errors };
}

export function validateAddressPatch(input: Record<string, unknown>): { data: AddressPatch; errors: FieldErrors } {
  const data: AddressPatch = {};
  const errors: FieldErrors = {};
  if (unknownKeys(input, patchKeys)) return { data: {}, errors: { form: "Provide only the address fields." } };
  if ("addressType" in input) data.addressType = readType(input.addressType, undefined, errors);
  if ("recipientName" in input) data.recipientName = requiredText(input.recipientName, 120, "Enter a recipient name of up to 120 characters.", "recipientName", errors);
  if ("phone" in input) {
    const phone = text(input.phone)?.trim() ?? "";
    if (!phonePattern.test(phone)) errors.phone = "Use an international number, for example +14155552671.";
    else data.phone = phone;
  }
  if ("addressLine1" in input) data.addressLine1 = requiredText(input.addressLine1, 200, "Enter address line 1 of up to 200 characters.", "addressLine1", errors);
  if ("addressLine2" in input) data.addressLine2 = optionalText(input.addressLine2, 200, "addressLine2", errors);
  if ("landmark" in input) data.landmark = optionalText(input.landmark, 150, "landmark", errors);
  if ("city" in input) data.city = requiredText(input.city, 100, "Enter a city of up to 100 characters.", "city", errors);
  if ("state" in input) data.state = requiredText(input.state, 100, "Enter a state of up to 100 characters.", "state", errors);
  if ("postalCode" in input) {
    const postalCode = text(input.postalCode)?.trim() ?? "";
    const pinError = deliveryPinError(postalCode);
    if (pinError) errors.postalCode = pinError;
    else data.postalCode = postalCode;
  }
  if (!Object.keys(data).length && !Object.keys(errors).length) errors.form = "Provide at least one address field.";
  if (Object.keys(errors).length) return { data: {}, errors };
  return { data, errors };
}

export function changedAddress(current: Address, input: Record<string, unknown>): { data: AddressPatch; errors: FieldErrors; unchanged: boolean } {
  const values = {
    addressType: input.addressType ?? current.addressType,
    recipientName: typeof input.recipientName === "string" ? input.recipientName : current.recipientName,
    phone: typeof input.phone === "string" ? input.phone : current.phone,
    addressLine1: typeof input.addressLine1 === "string" ? input.addressLine1 : current.addressLine1,
    addressLine2: "addressLine2" in input ? input.addressLine2 : current.addressLine2,
    landmark: "landmark" in input ? input.landmark : current.landmark,
    city: typeof input.city === "string" ? input.city : current.city,
    state: typeof input.state === "string" ? input.state : current.state,
    postalCode: typeof input.postalCode === "string" ? input.postalCode : current.postalCode,
  };
  const validated = validateAddressCreate({ ...values, country: "IN" });
  if (!validated.data) return { data: {}, errors: validated.errors, unchanged: false };
  const next = validated.data;
  const data: AddressPatch = {};
  if (next.addressType !== current.addressType) data.addressType = next.addressType;
  if (next.recipientName !== current.recipientName) data.recipientName = next.recipientName;
  if (next.phone !== current.phone) data.phone = next.phone;
  if (next.addressLine1 !== current.addressLine1) data.addressLine1 = next.addressLine1;
  if ((next.addressLine2 ?? null) !== (current.addressLine2 ?? null)) data.addressLine2 = next.addressLine2;
  if ((next.landmark ?? null) !== (current.landmark ?? null)) data.landmark = next.landmark;
  if (next.city !== current.city) data.city = next.city;
  if (next.state !== current.state) data.state = next.state;
  if (next.postalCode !== current.postalCode) data.postalCode = next.postalCode;
  return { data, errors: {}, unchanged: !Object.keys(data).length };
}

export function safeAddress(value: unknown): Address | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (typeof input.id !== "string" || !uuidPattern.test(input.id)) return null;
  if (!types.includes(input.addressType as AddressType)) return null;
  if (typeof input.recipientName !== "string" || typeof input.phone !== "string" || typeof input.addressLine1 !== "string") return null;
  if (input.addressLine2 !== null && typeof input.addressLine2 !== "string") return null;
  if (input.landmark !== null && typeof input.landmark !== "string") return null;
  if (typeof input.city !== "string" || typeof input.state !== "string" || typeof input.postalCode !== "string" || typeof input.country !== "string") return null;
  if (typeof input.isDefault !== "boolean" || typeof input.createdAt !== "string" || typeof input.updatedAt !== "string") return null;
  return {
    id: input.id, addressType: input.addressType as AddressType, recipientName: input.recipientName, phone: input.phone,
    addressLine1: input.addressLine1, addressLine2: input.addressLine2, landmark: input.landmark, city: input.city, state: input.state,
    postalCode: input.postalCode, country: input.country, isDefault: input.isDefault, createdAt: input.createdAt, updatedAt: input.updatedAt,
  };
}

export function addressFormValues(address: Address) {
  return {
    addressType: address.addressType, recipientName: address.recipientName, phone: address.phone, addressLine1: address.addressLine1,
    addressLine2: address.addressLine2 ?? "", landmark: address.landmark ?? "", city: address.city, state: address.state, postalCode: address.postalCode,
  };
}
