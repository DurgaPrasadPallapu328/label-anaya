"use client";

import { useId, useState, type ChangeEvent, type ReactNode } from "react";
import { PhoneField } from "./phone-field";
import { Icon } from "@/components/ui/icon";

export type Field = { readOnly?: boolean; name: string; label: string; type?: "text" | "email" | "tel" | "password"; autoComplete: string; required?: boolean; maxLength?: number; help?: string; defaultValue?: string };
export function FormField({ field, error, children, value, onValueChange, onChange }: { field: Field; error?: string; children?: ReactNode; value?: string; onChange?: (event: ChangeEvent<HTMLInputElement>) => void; onValueChange?: (value: string) => void }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const password = field.type === "password";
  const help = field.help === error ? undefined : field.help;
  const input = field.type === "tel" && onValueChange ? <PhoneField id={id} required={field.required !== false} value={value ?? ""} error={error} onValueChange={onValueChange} /> : <input readOnly={field.readOnly} id={id} name={field.name} type={password && visible ? "text" : field.type ?? "text"} autoComplete={field.autoComplete} required={field.required !== false} minLength={password ? 8 : undefined} maxLength={field.maxLength ?? (password ? 128 : 254)} aria-invalid={!!error} aria-describedby={`${help ? `${id}-help ` : ""}${error ? `${id}-error` : ""}`.trim() || undefined} spellCheck={false} autoCapitalize={field.type === "email" ? "none" : undefined} {...(value === undefined ? { defaultValue: field.defaultValue } : { value, onChange: onChange ?? (event => onValueChange?.(event.target.value)) })} />;
  return <div className="auth-field"><label htmlFor={id}>{field.label}{field.required === false ? " (optional)" : ""}</label>
    {password ? <div className="auth-password">{input}<button type="button" aria-controls={id} aria-label={`${visible ? "Hide" : "Show"} ${field.label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(!visible)}><Icon name={visible ? "eye-off" : "eye"} /></button></div> : input}
    {help && <p id={`${id}-help`} className="auth-help">{help}</p>}
    {error && <p id={`${id}-error`} className="auth-error">{error}</p>}
    {children}
  </div>;
}
