"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { addressFormValues, changedAddress, deliveryPinError, validateAddressCreate } from "@/lib/auth/address";
import { AuthError, createAddress, getAddress, listAddresses, updateAddress } from "@/lib/auth/client";
import { safeReturnTo } from "@/lib/auth/validation";
import type { Address, AddressType, FieldErrors } from "@/lib/auth/types";
import { rememberCheckoutAddress } from "@/lib/checkout/address";
import { checkDelivery } from "@/lib/delivery";
import { addressAreas } from "@/lib/address-areas";
import { deliveryWindow } from "@/components/shop/delivery-estimate";
import { BrandLoader } from "@/components/ui/brand-loader";
import { validatePhoneField } from "./validate-phone-field";
import { FormField, type Field } from "./form-field";

function addressReturnPath(value: string | null) {
  if (!value) return "/account/addresses";
  const next = safeReturnTo(value);
  return next === "/" ? "/account/addresses" : next;
}

const fields: Field[] = [
  { name: "recipientName", label: "Recipient name", autoComplete: "name", maxLength: 120 },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { name: "addressLine1", label: "Address line 1", autoComplete: "address-line1", maxLength: 200 },
  { name: "addressLine2", label: "Address line 2", autoComplete: "address-line2", maxLength: 200, required: false },
  { name: "landmark", label: "Landmark", autoComplete: "off", maxLength: 150, required: false },
  { name: "postalCode", label: "PIN code", autoComplete: "postal-code", maxLength: 6 },
  { name: "city", readOnly: true, label: "District", autoComplete: "address-level2", maxLength: 100 },
  { name: "state", readOnly: true, label: "State", autoComplete: "address-level1", maxLength: 100 },
];

const empty = { addressType: "home" as AddressType, recipientName: "", phone: "", addressLine1: "", addressLine2: "", landmark: "", city: "", state: "", postalCode: "" };

export function AddressForm({ id }: { id?: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const returnTo = addressReturnPath(search.get("returnTo"));
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [values, setValues] = useState(empty);
  const [current, setCurrent] = useState<Address | null>(null);
  const [canDefault, setCanDefault] = useState(false);
  const [makeDefault, setMakeDefault] = useState(false);
  const districts = addressAreas(checkDelivery(values.postalCode));
  const pinError = deliveryPinError(values.postalCode);

  function changeField(name: string, next: string) {
    if (name !== "postalCode") {
      setValues(prev => ({ ...prev, [name]: next }));
      return;
    }
    const areas = addressAreas(checkDelivery(next));
    const city = areas.length === 1 ? areas[0].district : "";
    const state = areas.length && areas.every(area => area.state === areas[0].state) ? areas[0].state : "";
    setValues(prev => ({ ...prev, postalCode: next, city, state }));
    setErrors(prev => {
      const updated = { ...prev };
      delete updated.postalCode;
      delete updated.city;
      delete updated.state;
      return updated;
    });
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        if (id) {
          const result = await getAddress(id);
          if (cancelled) return;
          setCurrent(result.address);
          const saved = addressFormValues(result.address);
          const areas = addressAreas(checkDelivery(saved.postalCode));
          const area = areas.length === 1 ? areas[0] : areas.find(item => item.district === saved.city && item.state === saved.state);
          setValues({ ...saved, city: area?.district ?? "", state: area?.state ?? "" });
        } else {
          const result = await listAddresses();
          if (!cancelled) setCanDefault(result.addresses.length > 0);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof AuthError ? cause.message : "Unable to load this address. Please try again.");
      } finally { if (!cancelled) setLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, [id]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = event.currentTarget;
    setError(""); setNotice("");
    if (id && current) {
      const result = changedAddress(current, values);
      validatePhoneField(values.phone, result.errors);
      setErrors(result.errors);
      if (Object.keys(result.errors).length) {
        form.querySelector<HTMLElement>(`[name="${Object.keys(result.errors)[0]}"]`)?.focus();
        setError("Please check the highlighted fields.");
        return;
      }
      if (result.unchanged) { setNotice("No changes to save."); return; }
      lock.current = true; setBusy(true);
      try { await updateAddress(id, result.data); if (returnTo.startsWith("/checkout?")) rememberCheckoutAddress(id); router.replace(returnTo); }
      catch (cause) {
        const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
        setError(failure.message); setErrors(failure.fields);
      } finally { lock.current = false; setBusy(false); }
      return;
    }
    const result = validateAddressCreate({ ...values, country: "IN", ...(canDefault && makeDefault ? { isDefault: true } : {}) });
    validatePhoneField(values.phone, result.errors);
    setErrors(result.errors);
    if (!result.data || result.errors.phone) {
      form.querySelector<HTMLElement>(`[name="${Object.keys(result.errors).find(key => key !== "form") ?? "recipientName"}"]`)?.focus();
      setError("Please check the highlighted fields.");
      return;
    }
    lock.current = true; setBusy(true);
    try {
      const created = await createAddress(result.data);
      if (returnTo.startsWith("/checkout?")) rememberCheckoutAddress(created.address.id);
      router.replace(returnTo);
    }
    catch (cause) {
      const failure = cause instanceof AuthError ? cause : new AuthError("Unable to complete your request. Please try again.", 0);
      setError(failure.message); setErrors(failure.fields);
    } finally { lock.current = false; setBusy(false); }
  }

  if (loading) return <BrandLoader />;
  if (id && !current) return <><p role="alert" className="auth-error">{error || "Address not found."}</p><nav className="auth-links"><Link href={returnTo}>{returnTo.startsWith("/checkout?") ? "Back to checkout" : "Back to addresses"}</Link></nav></>;

  return <>
    {notice && <p className="auth-notice" role="status">{notice}</p>}
    <form noValidate onSubmit={submit} className="auth-form" aria-label={id ? "Edit address" : "Add address"} aria-busy={busy}>
      <fieldset disabled={busy} className="auth-fields">
        <div className="auth-field">
          <label htmlFor="addressType">Address type</label>
          <select id="addressType" name="addressType" value={values.addressType} onChange={event => setValues(currentValues => ({ ...currentValues, addressType: event.target.value as AddressType }))}>
            <option value="home">Home</option>
            <option value="work">Work</option>
            <option value="other">Other</option>
          </select>
          {errors.addressType && <p className="auth-error">{errors.addressType}</p>}
        </div>
        {fields.map(field => <FormField key={field.name} field={field} error={field.name === "postalCode" && values.postalCode.length === 6 ? pinError : errors[field.name]} value={values[field.name as keyof typeof values]} onValueChange={next => changeField(field.name, next)}>
          {field.name === "postalCode" && <div role="status" className="auth-help">
            {districts.length > 0 ? <>
              <p>Estimated delivery in {deliveryWindow}.</p>
              {districts.length > 1 && <div className="flex flex-wrap gap-2">
                Select your district:
                {districts.map(({ district, state }) => <button type="button" key={district + state}
                  aria-pressed={values.city === district && values.state === state} className="underline aria-pressed:font-bold" onClick={() => setValues(prev => ({ ...prev, city: district, state }))}>
                  {district}, {state}
                </button>)}
              </div>}
            </> : values.postalCode.length < 6 && "Enter six digits to fill in your district and state."}
          </div>}
        </FormField>)}
        {!id && canDefault && <label className="auth-address-default"><input type="checkbox" checked={makeDefault} onChange={event => setMakeDefault(event.target.checked)} /> Make this my default address</label>}
      </fieldset>
      <button className="auth-button" type="submit" disabled={busy || !!pinError || !values.city || !values.state}>{busy ? "Please wait…" : "Save address"}</button>
    </form>
    <p role="alert" className="auth-error">{error}</p>
    <nav className="auth-links" aria-label="Account options"><Link href={returnTo}>{returnTo.startsWith("/checkout?") ? "Back to checkout" : "Back to addresses"}</Link></nav>
  </>;
}
