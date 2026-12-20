import { TAKEAWAY_STORE } from "./takeaway";

/**
 * Public business details shown on the legal and contact pages.
 * Change them here; every page reads from this object.
 */
export const BUSINESS = {
  legalName: "UPHAR SHOP",
  gstin: "20DKIPS2339F1ZB",
  email: "support@upharshoppe.in",
  grievanceOfficer: "Dipankar Sarkar",
  address: TAKEAWAY_STORE.address,
  phone: TAKEAWAY_STORE.phone,
  secondaryPhone: TAKEAWAY_STORE.secondaryPhone,
  hours: TAKEAWAY_STORE.pickupWindow,
  returnWindowDays: 3,
  unpaidOrderHoldDays: 3,
  lastUpdated: "20 December 2026",
} as const;

/** Turns "+91 91685 77390" into "tel:+919168577390". */
export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
