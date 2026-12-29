"use client";

import { useId, useRef, useState } from "react";
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import * as flags from "country-flag-icons/react/3x2";

const names = new Intl.DisplayNames("en", { type: "region" });
const countries = getCountries().map(code => ({
  code, name: names.of(code) ?? code, dial: "+" + getCountryCallingCode(code),
})).sort((a, b) => a.name.localeCompare(b.name, "en"));

function Flag({ code }: { code: CountryCode }) {
  const FlagIcon = flags[code as keyof typeof flags];
  return FlagIcon ? <FlagIcon aria-hidden="true" width="24" /> : <span>{code}</span>;
}

function splitNumber(value: string, fallback: CountryCode) {
  const parsed = parsePhoneNumberFromString(value);
  const country = parsed?.country ?? countries.find(item => value.startsWith(item.dial))?.code ?? fallback;
  return { country, digits: value.slice(getCountryCallingCode(country).length + 1) };
}

type Props = {
  id: string;
  value: string;
  required: boolean;
  error?: string;
  onValueChange: (value: string) => void;
};

export function PhoneField({ id, value, required, error, onValueChange }: Props) {
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState(() => ({ value, ...splitNumber(value, "IN") }));
  const { country, digits } = draft.value === value ? draft : splitNumber(value, "IN");
  const dial = "+" + getCountryCallingCode(country);
  const term = query.trim().toLowerCase();
  const prefix = term.startsWith("+") ? term : "+" + term;
  const results = open ? countries
    .filter(item => item.name.toLowerCase().includes(term) || item.code.toLowerCase() === term || item.dial.startsWith(prefix))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term))) : [];

  function update(code: CountryCode, number: string) {
    const parsed = parsePhoneNumberFromString(number, code);
    const next = number ? (parsed?.isPossible() ? parsed.number : "+" + getCountryCallingCode(code) + number) : "";
    setDraft({ country: code, digits: number, value: next });
    onValueChange(next);
  }

  function choose(code: CountryCode) {
    update(code, digits);
    setOpen(false);
    input.current?.focus();
  }

  function highlight(index: number) {
    setActive(index);
    document.getElementById(listId + "-" + index)?.scrollIntoView({ block: "nearest" });
  }

  return <div className="phone-field" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} type="button" className="phone-prefix" aria-expanded={open}
      aria-label={`Country code, ${names.of(country)} ${dial}`} aria-haspopup="listbox"
      onClick={() => { setQuery(""); setActive(0); setOpen(!open); }}>
      <Flag code={country} /> {dial} <span aria-hidden="true">▾</span>
    </button>
    <input id={id} ref={input} type="tel" inputMode="tel" name="phone" autoComplete="tel-national"
      placeholder="Phone number" required={required} value={digits} aria-invalid={!!error}
      aria-describedby={error ? id + "-error" : undefined}
      onChange={event => {
        const raw = event.target.value.trim();
        const number = raw.replace(/\D/g, "");
        if (raw.startsWith("+")) {
          const international = splitNumber("+" + number, country);
          if (number.startsWith(getCountryCallingCode(international.country))) {
            update(international.country, international.digits);
            return;
          }
        }
        update(country, number);
      }} />
    {open && <div className="phone-menu">
      <input autoFocus type="search" role="combobox" aria-expanded="true" aria-controls={listId}
        aria-activedescendant={results[active] ? listId + "-" + active : undefined}
        aria-label="Search country or dialing code" placeholder="Search country or code" value={query}
        onChange={event => { setQuery(event.target.value); setActive(0); document.getElementById(listId)?.scrollTo(0, 0); }}
        onKeyDown={event => {
          if (!["ArrowDown", "ArrowUp", "Escape", "Enter"].includes(event.key)) return;
          event.preventDefault();
          if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
          else if (event.key === "Enter") { if (results[active]) choose(results[active].code); }
          else if (results.length) highlight((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
        }} />
      <div role="listbox" id={listId} aria-label="Countries">
        {results.map(({ code, name, dial }, index) =>
          <div role="option" key={code} id={listId + "-" + index} aria-selected={country === code}
            data-active={index === active} onMouseDown={event => event.preventDefault()} onClick={() => choose(code)}>
            <Flag code={code} /><span>{name}</span><span>{dial}</span>
          </div>)}
      </div>
      {!results.length && <p role="status">No countries found</p>}
    </div>}
  </div>;
}
