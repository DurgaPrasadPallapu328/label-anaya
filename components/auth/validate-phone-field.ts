import { isPossiblePhoneNumber } from "libphonenumber-js";
import type { FieldErrors } from "@/lib/auth/types";

export function validatePhoneField(phone: string, errors: FieldErrors) {
  if (phone ? !isPossiblePhoneNumber(phone) : errors.phone) {
    errors.phone = "Enter a valid phone number for the selected country.";
  }
}
