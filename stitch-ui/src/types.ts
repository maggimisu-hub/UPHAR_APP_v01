export type ProductType = "jewellery" | "bangles" | "cosmetics";
export type ProductCollection = "none" | "bridal" | "festive" | "eye-makeup";

export type Product = {
  id: string;
  name: string;
  price: number;
  mrpPrice?: number | null;
  images: string[];
  media?: Array<{
    url: string;
    isVideo: boolean;
    displayOrder: number;
  }>;
  product_type: ProductType;
  product_collection: ProductCollection;
  is_returnable: boolean;
  return_policy_note?: string;
  /** Max quantity of this product (all sizes together) per order; null/undefined = only limited by stock. */
  max_per_order?: number | null;
  sizes: string[];
  description: string;
  tag: string;
  variantStock?: Record<string, number>;
  variantPrices?: Record<string, number>;
  variantMrpPrices?: Record<string, number | null>;
  variantDiscountPercents?: Record<string, number | null>;
  discount_percent?: number | null;
  featured?: boolean;
  newArrival?: boolean;
};

export type CartItem = {
  productId: string;
  size: string;
  quantity: number;
};

export type Address = {
  id: string;
  label: string;
  name: string;
  phone: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
};

export type OrderStatus = "confirmed" | "processing" | "delivered";
export type PaymentStatus = "unpaid" | "paid" | "pending" | "cod" | "failed";

export type CheckoutFormValues = {
  name: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
};

export type Order = {
  id: string;
  items: CartItem[];
  shipping: CheckoutFormValues;
  addressId?: string | null;
  subtotal: number;
  shippingCost: number;
  total: number;
  orderStatus: "pending" | "confirmed" | "ready" | "delivered" | "cancelled";
  paymentStatus: PaymentStatus;
  createdAt: string;
};

export type Testimonial = {
  id: string;
  name: string;
  city: string;
  quote: string;
};
