import type { Customer, FieldErrors, ProfilePatch } from "./types";

const allowed = ["firstName", "lastName", "phone"] as const;
const phonePattern = /^\+[1-9]\d{7,14}$/;

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

export function validateProfilePatch(input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors } {
  const data: ProfilePatch = {};
  const errors: FieldErrors = {};
  if (Object.keys(input).some(key => !allowed.includes(key as typeof allowed[number]))) {
    errors.form = "Provide only first name, last name, or phone.";
  }
  if ("firstName" in input) {
    const firstName = text(input.firstName)?.trim() ?? "";
    if (!firstName || firstName.length > 80) errors.firstName = "Enter a first name of up to 80 characters.";
    else data.firstName = firstName;
  }
  if ("lastName" in input) {
    if (input.lastName === null) data.lastName = null;
    else {
      const lastName = text(input.lastName);
      if (lastName === null || lastName.trim().length > 80) errors.lastName = "Use up to 80 characters.";
      else data.lastName = lastName.trim() || null;
    }
  }
  if ("phone" in input) {
    if (input.phone === null) data.phone = null;
    else {
      const phone = text(input.phone);
      if (phone === null) errors.phone = "Use an international number, for example +14155552671.";
      else {
        const trimmed = phone.trim();
        if (trimmed && !phonePattern.test(trimmed)) errors.phone = "Use an international number, for example +14155552671.";
        else data.phone = trimmed || null;
      }
    }
  }
  if (!Object.keys(data).length && !Object.keys(errors).length) errors.form = "Provide a first name, last name, or phone number.";
  if (errors.form === "Provide only first name, last name, or phone.") return { data: {}, errors };
  return { data, errors };
}

export function changedProfile(current: Pick<Customer, "firstName" | "lastName" | "phone">, input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors; unchanged: boolean } {
  const values = {
    firstName: typeof input.firstName === "string" ? input.firstName : "",
    lastName: typeof input.lastName === "string" ? input.lastName : "",
    phone: typeof input.phone === "string" ? input.phone : "",
  };
  const validated = validateProfilePatch(values);
  if (Object.keys(validated.errors).length) return { data: {}, errors: validated.errors, unchanged: false };
  const data: ProfilePatch = {};
  if (validated.data.firstName !== current.firstName) data.firstName = validated.data.firstName;
  if ((validated.data.lastName ?? null) !== current.lastName) data.lastName = validated.data.lastName ?? null;
  if ((validated.data.phone ?? null) !== current.phone) data.phone = validated.data.phone ?? null;
  return { data, errors: {} as FieldErrors, unchanged: !Object.keys(data).length };
}

export function profileFormValues(user: Pick<Customer, "firstName" | "lastName" | "phone">) {
  return { firstName: user.firstName, lastName: user.lastName ?? "", phone: user.phone ?? "" };
}

export function syncProfileFormValues(current: { firstName: string; lastName: string; phone: string }, previous: Pick<Customer, "firstName" | "lastName" | "phone">, next: Pick<Customer, "firstName" | "lastName" | "phone">) {
  const before = profileFormValues(previous);
  const pristine = current.firstName === before.firstName && current.lastName === before.lastName && current.phone === before.phone;
  return pristine ? profileFormValues(next) : current;
}
