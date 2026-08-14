export type ProductVariant = {
  colorName: string;
  sizes: string[];
  images: string[];
};

export type ProductFaq = {
  question: string;
  answer: string;
};

export type ProductReview = {
  author: string;
  location: string;
  rating: number;
  text: string;
};

export type ProductData = {
  title: string;
  description: string;
  basePrice: number;
  discountType: "none" | "flat" | "percent";
  discountValue: number;
  whatsappNumber: string;
  callNumber: string;
  variants: ProductVariant[];
  faqs: ProductFaq[];
  reviews: ProductReview[];
};

export function parseSizes(input: string | string[]): string[] {
  if (Array.isArray(input)) {
    return input.flatMap((s) => parseSizes(s));
  }
  return String(input || "")
    .split(/[\n,]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function coerceDiscountTypeFromJson(v: unknown): ProductData["discountType"] {
  if (v === "flat" || v === "percent" || v === "none") return v;
  return "none";
}

export function calculateFinalPrice(data: ProductData): number {
  if (data.discountType === "flat") return Math.max(0, data.basePrice - data.discountValue);
  if (data.discountType === "percent")
    return Math.max(0, data.basePrice - (data.basePrice * data.discountValue) / 100);
  return data.basePrice;
}
