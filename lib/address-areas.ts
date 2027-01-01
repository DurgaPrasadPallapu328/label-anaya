type Area = { district: string; state: string };

export function parseAreas(region: string): Area[] {
  return region.split(" / ").flatMap(label => {
    const [district, state] = label.split(", ");
    return district && state ? [{ district, state }] : [];
  });
}

// Older product-page lookups returned a region string instead of areas.
export function addressAreas(result: { status: string; areas?: Area[]; region?: string }): Area[] {
  if (result.status !== "available") return [];
  if (Array.isArray(result.areas)) return result.areas;
  return result.region ? parseAreas(result.region) : [];
}
