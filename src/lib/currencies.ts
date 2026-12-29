export interface CurrencyMeta {
  code: string;
  symbol: string;
  name: string;
}

/** ISO 4217 world currencies catalog, led by BDT as the primary workspace currency. */
export const WORLD_CURRENCIES: CurrencyMeta[] = [
  { code: "BDT", symbol: "৳", name: "Bangladeshi Taka" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "AED", symbol: "د.إ", name: "UAE Dirham" },
  { code: "SAR", symbol: "﷼", name: "Saudi Riyal" },
  { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "CNY", symbol: "¥", name: "Chinese Yuan" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "MYR", symbol: "RM", name: "Malaysian Ringgit" },
  { code: "PKR", symbol: "₨", name: "Pakistani Rupee" },
  { code: "CHF", symbol: "CHF", name: "Swiss Franc" },
  { code: "QAR", symbol: "QR", name: "Qatari Riyal" },
  { code: "KWD", symbol: "KD", name: "Kuwaiti Dinar" },
  { code: "OMR", symbol: "OMR", name: "Omani Rial" },
  { code: "BHD", symbol: "BD", name: "Bahraini Dinar" },
  { code: "KRW", symbol: "₩", name: "South Korean Won" },
  { code: "HKD", symbol: "HK$", name: "Hong Kong Dollar" },
  { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar" },
  { code: "THB", symbol: "฿", name: "Thai Baht" },
  { code: "IDR", symbol: "Rp", name: "Indonesian Rupiah" },
  { code: "PHP", symbol: "₱", name: "Philippine Peso" },
  { code: "VND", symbol: "₫", name: "Vietnamese Dong" },
  { code: "TRY", symbol: "₺", name: "Turkish Lira" },
  { code: "SEK", symbol: "kr", name: "Swedish Krona" },
  { code: "NOK", symbol: "kr", name: "Norwegian Krone" },
  { code: "DKK", symbol: "kr", name: "Danish Krone" },
  { code: "PLN", symbol: "zł", name: "Polish Zloty" },
  { code: "CZK", symbol: "Kč", name: "Czech Koruna" },
  { code: "HUF", symbol: "Ft", name: "Hungarian Forint" },
  { code: "BRL", symbol: "R$", name: "Brazilian Real" },
  { code: "MXN", symbol: "MX$", name: "Mexican Peso" },
  { code: "ZAR", symbol: "R", name: "South African Rand" },
  { code: "EGP", symbol: "E£", name: "Egyptian Pound" },
  { code: "NGN", symbol: "₦", name: "Nigerian Naira" },
  { code: "KES", symbol: "KSh", name: "Kenyan Shilling" },
  { code: "LKR", symbol: "Rs", name: "Sri Lankan Rupee" },
  { code: "NPR", symbol: "Rs", name: "Nepalese Rupee" },
  { code: "TWD", symbol: "NT$", name: "Taiwan Dollar" },
  { code: "ILS", symbol: "₪", name: "Israeli Shekel" },
  { code: "ARS", symbol: "AR$", name: "Argentine Peso" },
  { code: "CLP", symbol: "CL$", name: "Chilean Peso" },
  { code: "COP", symbol: "CO$", name: "Colombian Peso" },
  { code: "RUB", symbol: "₽", name: "Russian Ruble" },
];

const BY_CODE = new Map(WORLD_CURRENCIES.map((c) => [c.code, c]));

export function getCurrencyMeta(code: string): CurrencyMeta {
  const upper = code.toUpperCase();
  return BY_CODE.get(upper) ?? { code: upper, symbol: upper, name: upper };
}

export function filterCurrencies(query: string): CurrencyMeta[] {
  const q = query.trim().toLowerCase();
  if (!q) return WORLD_CURRENCIES;
  return WORLD_CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q),
  );
}

const DEFAULT_CURRENCY_KEY = "docdesk-default-currency";
const DEFAULT_CURRENCY_EVENT = "docdesk-default-currency-change";
const FALLBACK_CURRENCY = "BDT";

export function getDefaultCurrency(): string {
  if (typeof window === "undefined") return FALLBACK_CURRENCY;
  try {
    const raw = window.localStorage.getItem(DEFAULT_CURRENCY_KEY)?.trim().toUpperCase();
    return raw && raw !== "ALL" && /^[A-Z]{3}$/.test(raw) ? raw : FALLBACK_CURRENCY;
  } catch {
    return FALLBACK_CURRENCY;
  }
}

export function getDashboardDefaultCurrency(): string {
  if (typeof window === "undefined") return FALLBACK_CURRENCY;
  try {
    const raw = window.localStorage.getItem(DEFAULT_CURRENCY_KEY)?.trim().toUpperCase();
    if (raw === "ALL") return "";
    return raw && /^[A-Z]{3}$/.test(raw) ? raw : FALLBACK_CURRENCY;
  } catch {
    return FALLBACK_CURRENCY;
  }
}

export function setDefaultCurrency(code: string): string {
  const normalized = code.trim().toUpperCase();
  const isAll = normalized === "" || normalized === "ALL";
  if (!isAll && !/^[A-Z]{3}$/.test(normalized)) return getDefaultCurrency();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEFAULT_CURRENCY_KEY, isAll ? "ALL" : normalized);
      window.dispatchEvent(new Event(DEFAULT_CURRENCY_EVENT));
    } catch {
      // ignore storage quota / privacy mode errors
    }
  }
  return isAll ? "" : normalized;
}

export function subscribeDefaultCurrency(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === DEFAULT_CURRENCY_KEY || e.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(DEFAULT_CURRENCY_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(DEFAULT_CURRENCY_EVENT, callback);
  };
}
