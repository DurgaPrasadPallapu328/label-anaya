"use client";

import { VerificationReminder } from "@/components/auth/verification-reminder";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthError, profileRequest } from "@/lib/auth/client";
import { changedProfile, syncProfileFormValues } from "@/lib/auth/profile";
import type { FieldErrors } from "@/lib/auth/types";
import { validatePhoneField } from "./validate-phone-field";
import { FormField, type Field } from "./form-field";
import { useSession } from "./session-provider";

const fields: Field[] = [
  { name: "firstName", label: "First name", autoComplete: "given-name", maxLength: 80 },
  { name: "lastName", label: "Last name", autoComplete: "family-name", maxLength: 80, required: false },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", required: false },
];
const emailField: Field = { name: "email", label: "Email", type: "email", autoComplete: "email", maxLength: 254 };

export function ProfileForm() {
  const router = useRouter();
  const session = useSession();
  const user = session.user;
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [values, setValues] = useState({ firstName: user?.firstName ?? "", lastName: user?.lastName ?? "", phone: user?.phone ?? "", email: user?.email ?? "" });
  const previousUser = useRef(user);
  useEffect(() => {
    if (!user || !previousUser.current) { previousUser.current = user; return; }
    setValues(currentValues => syncProfileFormValues(currentValues, previousUser.current!, user));
    previousUser.current = user;
  }, [user]);
  if (!user) return null;
  const current = user;
  const emailDirty = !current.emailVerified && values.email.trim().toLowerCase() !== current.email;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    const result = changedProfile(current, current.emailVerified ? { firstName: values.firstName, lastName: values.lastName, phone: values.phone } : values);
    validatePhoneField(values.phone, result.errors);
    setErrors(result.errors); setError(""); setNotice("");
    if (Object.keys(result.errors).length) {
      const firstInvalid = [...fields, emailField].find(field => result.errors[field.name]);
      if (firstInvalid) form.querySelector<HTMLInputElement>(`[name="${firstInvalid.name}"]`)?.focus();
      setError("Please check the highlighted fields.");
      return;
    }
    if (result.unchanged) { setNotice("No changes to save."); return; }
    lock.current = true; setBusy(true);
    try {
      const saved = await profileRequest(result.data);
      session.setCustomer(saved.user);
      router.replace("/account");
    } catch (cause) {
      const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
      setError(failure.message); setErrors(failure.fields);
    } finally { lock.current = false; setBusy(false); }
  }

  return <>
    {notice && <p className="auth-notice" role="status">{notice}</p>}
    <form noValidate onSubmit={submit} className="auth-form" aria-label="Edit profile" aria-busy={busy}>
      <fieldset disabled={busy} className="auth-fields">
        {fields.map(field => <FormField key={field.name} field={field} error={errors[field.name]} value={values[field.name as keyof typeof values]} onValueChange={next => setValues(currentValues => ({ ...currentValues, [field.name]: next }))} />)}
        {current.emailVerified
          ? <dl className="auth-account-details"><div><dt>Email</dt><dd className="auth-account-email"><span>{current.email}</span><VerificationReminder key={current.id} link /></dd></div></dl>
          : <div className="auth-profile-email">
              <div className="auth-profile-email-row">
                <FormField field={emailField} error={errors.email} value={values.email} onValueChange={next => setValues(currentValues => ({ ...currentValues, email: next }))} />
                {!emailDirty && <VerificationReminder key={current.id} link />}
              </div>
              {emailDirty && <p className="auth-help">Save changes before verifying a new email.</p>}
            </div>}
      </fieldset>
      <button className="auth-button" type="submit" disabled={busy}>{busy ? "Please wait…" : "Save changes"}</button>
    </form>
    <p role="alert" className="auth-error">{error}</p>
    <nav className="auth-links" aria-label="Account options"><Link href="/account">Back to My Account</Link></nav>
  </>;
}
