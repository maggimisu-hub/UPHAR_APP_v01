import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import ErrorBoundary from "./components/ErrorBoundary";
import Layout from "./components/Layout";
import { StoreProvider } from "./context/StoreContext";
import Account from "./pages/Account";
import Addresses from "./pages/Addresses";
import AIStylist from "./pages/AIStylist";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Home from "./pages/Home";
import { ContactPage, PrivacyPage, ReturnsPage, TermsPage } from "./pages/Legal";
import NotFound from "./pages/NotFound";
import OrderDetails from "./pages/OrderDetails";
import OrderSuccess from "./pages/OrderSuccess";
import ProductDetail from "./pages/ProductDetail";
import Men from "./pages/Men";
import Shop from "./pages/Shop";
import Wishlist from "./pages/Wishlist";
import Women from "./pages/Women";

// Admin pages are loaded only when an admin opens them, so shoppers do not download them.
const AdminLayout = lazy(() => import("./pages/Admin"));
const AdminInventory = lazy(() => import("./pages/Admin/Inventory"));
const AdminOrders = lazy(() => import("./pages/Admin/Orders"));
const AdminProducts = lazy(() => import("./pages/Admin/Products"));
const AdminHeroContent = lazy(() => import("./pages/Admin/HeroContent"));
const AdminVoiceTraining = lazy(() => import("./pages/Admin/VoiceTraining"));

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="collection/:collection" element={<Shop />} />
                <Route path="type/:type" element={<Shop />} />
                <Route path="shop" element={<Shop />} />
                {/* Legacy redirects — old /men and /women bookmarks */}
                <Route path="men" element={<Men />} />
                <Route path="women" element={<Women />} />
                <Route path="product/:id" element={<ProductDetail />} />
                <Route path="cart" element={<Cart />} />
                <Route path="checkout" element={<Checkout />} />
                {/* Online payment is disabled (pay at store); old payment links go to the account page. */}
                <Route path="payment" element={<Navigate to="/account" replace />} />
                <Route path="payment/return" element={<Navigate to="/account" replace />} />
                <Route path="payment-failed" element={<Navigate to="/account" replace />} />
                <Route path="order-success/:id" element={<OrderSuccess />} />
                <Route path="order/:id" element={<OrderDetails />} />
                <Route path="account" element={<Account />} />
                <Route path="wishlist" element={<Wishlist />} />
                <Route path="addresses" element={<Addresses />} />
                <Route path="stylist" element={<AIStylist />} />
                <Route path="try-on" element={<Navigate to="/shop" replace />} />
                <Route path="contact" element={<ContactPage />} />
                <Route path="returns" element={<ReturnsPage />} />
                <Route path="privacy" element={<PrivacyPage />} />
                <Route path="terms" element={<TermsPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<AdminProducts />} />
                <Route path="products" element={<AdminProducts />} />
                <Route path="inventory" element={<AdminInventory />} />
                <Route path="orders" element={<AdminOrders />} />
                <Route path="hero" element={<AdminHeroContent />} />
                <Route path="voice-training" element={<AdminVoiceTraining />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </StoreProvider>
    </ErrorBoundary>
  );
}
