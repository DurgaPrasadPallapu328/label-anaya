import type { Customer, FieldErrors, ProfilePatch } from "./types";

const allowed = ["firstName", "lastName", "phone", "email"] as const;
const phonePattern = /^\+[1-9]\d{7,14}$/;
const emailPattern = /^[a-z\d.!#$%&'*+\/=?^_`{|}~-]+@[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)+$/i;

function text(value: unknown) {
  return typeof value === "string" ? value : null;
}

export function validateProfilePatch(input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors } {
  const data: ProfilePatch = {};
  const errors: FieldErrors = {};
  if (Object.keys(input).some(key => !allowed.includes(key as typeof allowed[number]))) {
    errors.form = "Provide only first name, last name, phone, or email.";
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
  if ("email" in input) {
    const email = text(input.email)?.trim().toLowerCase() ?? "";
    if (!email || email.length > 254 || !emailPattern.test(email)) errors.email = "Enter a valid email address.";
    else data.email = email;
  }
  if (!Object.keys(data).length && !Object.keys(errors).length) errors.form = "Provide a first name, last name, phone number, or email.";
  if (errors.form === "Provide only first name, last name, phone, or email.") return { data: {}, errors };
  return { data, errors };
}

export function changedProfile(current: Pick<Customer, "firstName" | "lastName" | "phone"> & Partial<Pick<Customer, "email" | "emailVerified">>, input: Record<string, unknown>): { data: ProfilePatch; errors: FieldErrors; unchanged: boolean } {
  const values = {
    firstName: typeof input.firstName === "string" ? input.firstName : "",
    lastName: typeof input.lastName === "string" ? input.lastName : "",
    phone: typeof input.phone === "string" ? input.phone : "",
    ...(typeof input.email === "string" ? { email: input.email } : {}),
  };
  const validated = validateProfilePatch(values);
  if (Object.keys(validated.errors).length) return { data: {}, errors: validated.errors, unchanged: false };
  const data: ProfilePatch = {};
  if (validated.data.firstName !== current.firstName) data.firstName = validated.data.firstName;
  if ((validated.data.lastName ?? null) !== current.lastName) data.lastName = validated.data.lastName ?? null;
  if ((validated.data.phone ?? null) !== current.phone) data.phone = validated.data.phone ?? null;
  if (!current.emailVerified && validated.data.email && validated.data.email !== current.email) data.email = validated.data.email;
  return { data, errors: {} as FieldErrors, unchanged: !Object.keys(data).length };
}

export function profileFormValues(user: Pick<Customer, "firstName" | "lastName" | "phone"> & Partial<Pick<Customer, "email">>): { firstName: string; lastName: string; phone: string; email: string } {
  return { firstName: user.firstName, lastName: user.lastName ?? "", phone: user.phone ?? "", email: user.email ?? "" };
}

export function syncProfileFormValues(current: { firstName: string; lastName: string; phone: string; email: string }, previous: Pick<Customer, "firstName" | "lastName" | "phone"> & Partial<Pick<Customer, "email">>, next: Pick<Customer, "firstName" | "lastName" | "phone"> & Partial<Pick<Customer, "email">>) {
  const before = profileFormValues(previous);
  const pristine = current.firstName === before.firstName && current.lastName === before.lastName && current.phone === before.phone && (current.email ?? "") === before.email;
  return pristine ? profileFormValues(next) : current;
}
