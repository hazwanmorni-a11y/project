import type { CurrencyCode } from "../money";
import type { OpeningHours } from "../hours";

export type OptionChoice = { id: string; label: string; price_delta_cents: number };

export type ProductOption = {
  id: string;
  group_name: string;
  choices: OptionChoice[];
  required: boolean;
  max_choices: number;
};

export type CatalogProduct = {
  id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_cents: number;
  image_url: string | null;
  remaining: number | null;
  sold_out: boolean;
  options: ProductOption[];
};

export type CatalogBusiness = {
  id: string;
  name: string;
  slug: string;
  category: string;
  whatsapp_number: string;
  currency: CurrencyCode;
  timezone: string;
  address: string | null;
  logo_url: string | null;
  opening_hours: OpeningHours;
  is_open: boolean;
  blackout_today: boolean;
  mode: "orders" | "appointments" | "both";
  allow_asap: boolean;
  has_slots: boolean;
  has_services: boolean;
  /** Today's date (YYYY-MM-DD) in the business time zone. */
  today: string;
};

export type Catalog = {
  business: CatalogBusiness;
  categories: { id: string; name: string }[];
  products: CatalogProduct[];
};

/** optionId -> chosen choice ids */
export type Selection = Record<string, string[]>;
