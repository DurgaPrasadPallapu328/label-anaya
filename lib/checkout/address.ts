const key = "label-anaya:checkout:address";

export function rememberCheckoutAddress(id: string) {
  if (!id || typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(key, id);
}

export function readCheckoutAddress() {
  if (typeof sessionStorage === "undefined") return "";
  return sessionStorage.getItem(key) || "";
}

export function preferredCheckoutAddress(addresses: { id: string; isDefault: boolean }[], saved = readCheckoutAddress()) {
  return addresses.find(address => address.id === saved)?.id
    || addresses.find(address => address.isDefault)?.id
    || addresses[0]?.id
    || "";
}
