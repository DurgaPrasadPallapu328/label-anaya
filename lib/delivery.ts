// Department of Posts, All India Pincode Directory, downloaded 2027-01-02.
// https://data.gov.in/resource/all-india-pincode-directory-till-last-month
// Grouped by delivery district/state. The empty group lacks a delivery office or usable location.
import groups from "./delivery-pins.json";
import { parseAreas } from "./address-areas";

const locations = new Map<string, string>();
for (const [region, codes] of Object.entries(groups)) {
  for (const code of codes.split(" ")) locations.set(code, region);
}

export function checkDelivery(pin: string) {
  const region = locations.get(pin);
  if (region === undefined) return { status: "unknown" } as const;
  if (!region) return { status: "no-office" } as const;
  return { status: "available", areas: parseAreas(region) } as const;
}
