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

export type AuthAction = "login" | "register" | "me" | "logout" | "change-password" | "forgot-password" | "reset-password" | "verify-email" | "send-verification-email";
export type AuthFields = Record<string, string>;
export type FieldErrors = Record<string, string>;
export type ProfilePatch = { firstName?: string; lastName?: string | null; phone?: string | null };
