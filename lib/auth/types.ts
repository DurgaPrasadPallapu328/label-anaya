export type Customer = {
  id: string;
  userCode: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  role: string;
  status: string;
  emailVerified: boolean;
};

export type AuthAction = "login" | "register" | "me" | "logout" | "change-password" | "forgot-password" | "verify-reset-otp" | "reset-password" | "verify-email" | "send-verification-email" | "send-verification-otp" | "verify-email-otp";
export type AuthFields = Record<string, string>;
export type FieldErrors = Record<string, string>;
export type ProfilePatch = { firstName?: string; lastName?: string | null; phone?: string | null; email?: string };
export type AddressType = "home" | "work" | "other";
export type Address = {
  id: string;
  addressType: AddressType;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};
export type AddressCreate = {
  addressType: AddressType;
  recipientName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: "IN";
  isDefault?: boolean;
};
export type AddressPatch = {
  addressType?: AddressType;
  recipientName?: string;
  phone?: string;
  addressLine1?: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city?: string;
  state?: string;
  postalCode?: string;
};
