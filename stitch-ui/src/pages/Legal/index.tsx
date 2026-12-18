import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { BUSINESS, telHref } from "../../lib/business";
import { usePageMeta } from "../../lib/seo";

function LegalPage({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: ReactNode;
}) {
  usePageMeta({ title, description: intro });

  return (
    <article className="container-shell py-16 sm:py-20">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-medium uppercase tracking-[0.24em] text-muted">Uphar Shop</p>
        <h1 className="mt-3 text-[1.75rem] font-bold leading-[1.25] text-primary sm:text-[2rem]">{title}</h1>
        <p className="mt-4 text-sm leading-7 text-muted">{intro}</p>
        <p className="mt-2 text-xs text-muted">Last updated: {BUSINESS.lastUpdated}</p>
        <div className="mt-10 space-y-8 text-sm leading-7 text-charcoal/90 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-primary [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_a]:underline [&_a]:underline-offset-2">
          {children}
        </div>
      </div>
    </article>
  );
}

function ContactLines() {
  return (
    <ul>
      <li>
        Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
      </li>
      <li>
        Phone: <a href={telHref(BUSINESS.phone)}>{BUSINESS.phone}</a> /{" "}
        <a href={telHref(BUSINESS.secondaryPhone)}>{BUSINESS.secondaryPhone}</a>
      </li>
      <li>Store: {BUSINESS.address}</li>
      <li>Hours: {BUSINESS.hours}</li>
    </ul>
  );
}

export function ContactPage() {
  return (
    <LegalPage
      title="Contact & Grievance"
      intro="Questions about an order, a product or this website? Reach us here. We reply during store hours."
    >
      <section>
        <h2>Seller details</h2>
        <ul>
          <li>Business name: {BUSINESS.legalName}</li>
          <li>GSTIN: {BUSINESS.gstin}</li>
          <li>Address: {BUSINESS.address}</li>
        </ul>
      </section>
      <section>
        <h2>Customer support</h2>
        <ContactLines />
        <p className="mt-3">Please mention your order ID when you contact us about an order.</p>
      </section>
      <section>
        <h2>Grievance officer</h2>
        <p>
          If you have a complaint about a product, an order or how we handle your personal data, write to our grievance
          officer. We acknowledge complaints within 48 hours and aim to resolve them within one month.
        </p>
        <ul>
          <li>Name: {BUSINESS.grievanceOfficer}</li>
          <li>
            Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
          </li>
          <li>
            Phone: <a href={telHref(BUSINESS.phone)}>{BUSINESS.phone}</a>
          </li>
          <li>Address: {BUSINESS.address}</li>
        </ul>
      </section>
    </LegalPage>
  );
}

export function ReturnsPage() {
  return (
    <LegalPage
      title="Returns, Refunds & Cancellations"
      intro={`You can return eligible items at the store within ${BUSINESS.returnWindowDays} days of pickup. Refunds are paid in cash or by UPI.`}
    >
      <section>
        <h2>How orders work</h2>
        <ul>
          <li>Orders placed on this website are reserved for in-store pickup. We do not ship.</li>
          <li>You pay at the store, in cash or by UPI, when you collect your order.</li>
          <li>Please show your order ID at the counter when you collect.</li>
          <li>
            Wait until your order shows <strong>Ready for pickup</strong> in your account before visiting the store.
          </li>
        </ul>
      </section>
      <section>
        <h2>Returns</h2>
        <ul>
          <li>
            Eligible items can be returned or exchanged at the store within {BUSINESS.returnWindowDays} days of pickup.
          </li>
          <li>Bring the item unused, in its original packaging, together with your order ID or bill.</li>
          <li>
            Items marked <strong>Final Sale</strong> on the product page cannot be returned or exchanged.
          </li>
          <li>
            If an item is damaged or not what you ordered, tell us at pickup or contact us within{" "}
            {BUSINESS.returnWindowDays} days.
          </li>
        </ul>
      </section>
      <section>
        <h2>Refunds</h2>
        <p>
          Approved refunds are paid at the store in cash or by UPI, using the same method you paid with where possible.
        </p>
      </section>
      <section>
        <h2>Cancellations</h2>
        <ul>
          <li>
            To cancel an order before pickup, contact us with your order ID. Nothing has been paid yet, so there is no
            charge.
          </li>
          <li>
            Orders that are not collected within {BUSINESS.unpaidOrderHoldDays} days may be cancelled and the items
            returned to stock.
          </li>
        </ul>
      </section>
      <section>
        <h2>Contact</h2>
        <ContactLines />
      </section>
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro={`This policy explains what personal data ${BUSINESS.legalName} collects through this website, why, and how you can control it.`}
    >
      <section>
        <h2>Who we are</h2>
        <p>
          {BUSINESS.legalName} (GSTIN {BUSINESS.gstin}), {BUSINESS.address}, is responsible for the personal data
          described here.
        </p>
      </section>
      <section>
        <h2>What we collect</h2>
        <ul>
          <li>Account details: your email address, and your name if you sign in with Google.</li>
          <li>Pickup details you enter at checkout: name, phone number, address, city and pincode.</li>
          <li>Order details: items, quantities, prices, order and payment status.</li>
          <li>
            Your bag, wishlist and any contact details you save in the address book are stored only on your own device.
            Saved contact details are cleared from the device when you sign out.
          </li>
          <li>
            If you use the voice assistant, your browser converts speech to text; we do not store recordings.
          </li>
        </ul>
      </section>
      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>To create and manage your account and orders.</li>
          <li>To identify you when you collect an order and to contact you about it.</li>
          <li>To keep records required by law, such as tax and sales records.</li>
        </ul>
        <p className="mt-3">We do not sell your personal data and we do not use it for third-party advertising.</p>
      </section>
      <section>
        <h2>Who processes it</h2>
        <p>
          Our website is hosted by Netlify and our database and sign-in service are provided by Supabase. They process
          data on our behalf only to run this website. Google processes your sign-in if you choose "Continue with
          Google".
        </p>
      </section>
      <section>
        <h2>How long we keep it</h2>
        <p>
          We keep account and order records while your account is active and for as long as tax and accounting law
          requires. You can ask us to delete your account at any time; we then delete or anonymise data we are not
          required to keep.
        </p>
      </section>
      <section>
        <h2>Your rights</h2>
        <p>
          You can ask to access, correct or delete your personal data, or withdraw your consent, by writing to{" "}
          <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>. For complaints, contact our grievance officer,{" "}
          {BUSINESS.grievanceOfficer} (details on the <Link to="/contact">Contact</Link> page).
        </p>
      </section>
      <section>
        <h2>Security</h2>
        <p>
          Data is sent over encrypted connections, and access to your orders and addresses is restricted to your own
          account and to authorised store staff.
        </p>
      </section>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title="Terms of Use"
      intro={`These terms apply when you use this website or place a pickup order with ${BUSINESS.legalName}.`}
    >
      <section>
        <h2>Seller</h2>
        <p>
          This website is operated by {BUSINESS.legalName} (GSTIN {BUSINESS.gstin}), {BUSINESS.address}.
        </p>
      </section>
      <section>
        <h2>Orders and prices</h2>
        <ul>
          <li>All prices are in Indian Rupees and include applicable taxes unless stated otherwise.</li>
          <li>
            Placing an order reserves the items for store pickup. The sale is completed when you pay and collect at
            the store.
          </li>
          <li>
            We may limit quantities, decline or cancel an order (for example if an item is out of stock or a price was
            shown incorrectly). You will not be charged for a cancelled order.
          </li>
          <li>Product photos are for illustration; packaging and shades may vary slightly.</li>
        </ul>
      </section>
      <section>
        <h2>Your account</h2>
        <p>
          Keep your sign-in details private. You are responsible for orders placed from your account. We may suspend
          accounts that misuse the website, for example by repeatedly reserving items without collecting them.
        </p>
      </section>
      <section>
        <h2>Returns and refunds</h2>
        <p>
          See our <Link to="/returns">Returns, Refunds &amp; Cancellations</Link> policy.
        </p>
      </section>
      <section>
        <h2>Privacy</h2>
        <p>
          See our <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </section>
      <section>
        <h2>Governing law</h2>
        <p>
          These terms are governed by the laws of India. Courts in Ramgarh, Jharkhand have jurisdiction, without
          affecting your rights as a consumer.
        </p>
      </section>
      <section>
        <h2>Contact</h2>
        <ContactLines />
      </section>
    </LegalPage>
  );
}
