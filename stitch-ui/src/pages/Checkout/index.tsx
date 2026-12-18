import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import Button from "../../components/Button";
import Input from "../../components/Input";
import PriceDisplay from "../../components/PriceDisplay";
import SectionTitle from "../../components/SectionTitle";
import Textarea from "../../components/Textarea";
import { useStore } from "../../context/StoreContext";
import { formatPrice } from "../../lib/format";
import { getProductTypeCopy } from "../../lib/productTypeLabels";
import { TAKEAWAY_STORE } from "../../lib/takeaway";
import type { CheckoutFormValues } from "../../types";

const initialForm: CheckoutFormValues = {
  name: "",
  phone: "",
  address: "",
  city: "",
  pincode: "",
};

export default function Checkout() {
  const navigate = useNavigate();
  const { cartDetailed, cartSubtotal, placeOrder, isUserAuthenticated, authLoading, productsLoading } = useStore();
  const [values, setValues] = useState<CheckoutFormValues>(initialForm);
  const [errors, setErrors] = useState<Partial<Record<keyof CheckoutFormValues, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);

  if (authLoading || productsLoading) {
    return (
      <section className="container-shell py-16 sm:py-20 text-center">
        <p className="text-muted">Loading your selection...</p>
      </section>
    );
  }

  if (!isUserAuthenticated) {
    return <Navigate to="/account" replace />;
  }

  if (createdOrderId) {
    return <Navigate to={`/order/${createdOrderId}`} replace />;
  }

  if (cartDetailed.length === 0 && !isSubmitting) {
    return <Navigate to="/cart" replace />;
  }

  const updateField = (field: keyof CheckoutFormValues, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError(null);
  };

  const validate = () => {
    const nextErrors: Partial<Record<keyof CheckoutFormValues, string>> = {};
    if (!values.name.trim()) nextErrors.name = "Name is required.";
    if (!/^\d{10}$/.test(values.phone.trim())) nextErrors.phone = "Enter a valid 10 digit phone number.";
    if (!values.address.trim()) nextErrors.address = "Address is required.";
    if (!values.city.trim()) nextErrors.city = "City is required.";
    if (!/^\d{6}$/.test(values.pincode.trim())) nextErrors.pincode = "Enter a valid 6 digit pincode.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const mapCheckoutError = (err: unknown): string => {
    if (err instanceof Error) {
      const msg = err.message.toLowerCase();
      if (msg.includes("authentication required") || msg.includes("must be signed in") || msg.includes("session")) {
        return "Your session has expired. Please sign in again.";
      }
      if (msg.includes("invalid") || msg.includes("missing inventory") || msg.includes("cart mismatch")) {
        return "Some items in your cart are no longer available. Please update your cart.";
      }
      if (msg.includes("insufficient stock")) {
        return "Insufficient stock for one or more items. Please check quantity.";
      }
      if (msg.includes("open order limit")) {
        return "You already have the maximum number of open orders. Please collect or cancel an existing order first, or call the store.";
      }
      if (msg.includes("order limit exceeded")) {
        const match = err.message.match(/at most (\d+) of "([^"]+)"/);
        return match
          ? `You can order at most ${match[1]} of "${match[2]}" in one order. Please reduce the quantity, or call the store for larger orders.`
          : "One item is above the per-order limit. Please reduce the quantity.";
      }
      if (msg.includes("blocked users")) {
        return "Your account cannot place orders right now. Please contact the store.";
      }
    }
    return "We encountered an error processing your order. Please try again.";
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    if (isSubmitting) {
      return;
    }
    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const order = await placeOrder(values);
      if (!order) {
        setSubmitError("Failed to initiate order. Please try again.");
        setIsSubmitting(false);
        return;
      }

      setCreatedOrderId(order.id);
    } catch (error) {
      console.error("Order placement failed", error);
      setSubmitError(mapCheckoutError(error));
      setIsSubmitting(false);
    }
  };

  return (
    <section className="container-shell py-16 sm:py-20">
      <SectionTitle
        eyebrow="Checkout"
        title="Complete order for store pickup."
        body="We do not ship. Pay at the store when the order is Ready."
      />

      <div className="mt-10 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <form onSubmit={handleSubmit} className="space-y-5 rounded-[32px] border border-primary/15 bg-ivory p-6 sm:p-8">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-muted">Pickup contact</p>
            <h2 className="mt-3 text-[1.375rem] font-bold leading-[1.25] text-primary">Pickup reservation</h2>
          </div>

          <div className="rounded-[24px] border border-accent/20 bg-accent/5 p-5 text-sm">
            <p className="text-[11px] uppercase tracking-[0.24em] text-accent font-semibold">Store pickup location</p>
            <p className="mt-2 font-medium text-primary">{TAKEAWAY_STORE.address}</p>
            <p className="mt-1 text-xs text-muted">Hours: {TAKEAWAY_STORE.pickupWindow}</p>
            <p className="mt-1 text-xs text-muted">Store Contact: <a href="tel:+919168577390" className="underline hover:text-primary">{TAKEAWAY_STORE.phone}</a> / <a href="tel:+917769877390" className="underline hover:text-primary">{TAKEAWAY_STORE.secondaryPhone}</a></p>
            <p className="mt-3 text-xs font-medium text-primary">Pay in person when you collect your order. We will notify you once it is ready.</p>
          </div>

          {submitError && (
            <div className="rounded-[16px] border border-primary/10 bg-primary/5 p-4 text-sm text-primary">
              <p>{submitError}</p>
            </div>
          )}
          <Input label="Name" value={values.name} onChange={(event) => updateField("name", event.target.value)} error={errors.name} placeholder="Full name" />
          <Input label="Phone" value={values.phone} onChange={(event) => updateField("phone", event.target.value)} error={errors.phone} placeholder="10 digit mobile number" inputMode="numeric" />
          
          <div className="pt-1">
            <p className="text-xs text-muted">
              This is not a delivery address. We use it to identify you at pickup.
            </p>
          </div>

          <Textarea label="Contact Address / ID Record" value={values.address} onChange={(event) => updateField("address", event.target.value)} error={errors.address} placeholder="House number, street, area" />
          <div className="grid gap-5 grid-cols-1 md:grid-cols-2">
            <Input label="City" value={values.city} onChange={(event) => updateField("city", event.target.value)} error={errors.city} placeholder="City" />
            <Input label="Pincode" value={values.pincode} onChange={(event) => updateField("pincode", event.target.value)} error={errors.pincode} placeholder="6 digit pincode" inputMode="numeric" />
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting || authLoading || productsLoading}>
            {isSubmitting ? "Placing order..." : "Place pickup order"}
          </Button>
          <p className="text-center text-xs leading-6 text-muted">
            By placing this order you agree to our <Link to="/terms" className="underline">Terms</Link>,{" "}
            <Link to="/returns" className="underline">Returns &amp; Cancellations</Link> and{" "}
            <Link to="/privacy" className="underline">Privacy Policy</Link>.
          </p>
        </form>

        <aside className="rounded-[32px] border border-primary/15 bg-ivory p-6 sm:p-8">
          <p className="text-[11px] uppercase tracking-[0.3em] text-muted">Order preview</p>
          <div className="mt-6 space-y-4">
            {cartDetailed.map((line) => (
              <div key={`${line.product.id}-${line.size}`} className="flex items-center justify-between gap-4 border-b border-primary/15 pb-4 text-sm">
                <div>
                  <p className="text-primary">{line.product.name}</p>
                  <p className="mt-1 text-muted">
                    {getProductTypeCopy(line.product.product_type).lineItemLabel}: {line.size} x {line.quantity}
                  </p>
                  {!line.product.is_returnable && (
                    <p className="mt-1 text-[10px] font-bold text-accent uppercase tracking-tighter italic">Final Sale</p>
                  )}
                </div>
                <PriceDisplay
                  price={line.lineTotal}
                  mrpPrice={line.unitMrpPrice ? line.unitMrpPrice * line.quantity : null}
                  discountPercent={line.unitDiscountPercent}
                  size="compact"
                />
              </div>
            ))}
          </div>
          <div className="mt-6 space-y-3 text-sm text-muted">
            <div className="flex items-center justify-between">
              <span>Subtotal</span>
              <span className="text-primary">{formatPrice(cartSubtotal)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Fulfilment</span>
              <span className="text-primary">Store pickup (Pay at store)</span>
            </div>
            <div className="flex items-center justify-between border-t border-primary/15 pt-4 text-base">
              <span className="text-primary">Total</span>
              <span className="font-medium text-primary">{formatPrice(cartSubtotal)}</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
