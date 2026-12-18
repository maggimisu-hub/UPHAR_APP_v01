import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
  type ReactNode,
} from "react";

import { supabase } from "../lib/supabaseClient";
import { productService } from "../services/productService";
import { orderService } from "../services/orderService";
import {
  getCurrentUser,
  sendEmailOtp,
  signInWithEmail,
  signInWithGoogle,
  signOutCurrentUser,
  signUpWithEmail,
  verifyEmailOtp,
} from "../services/authService";
import type { Address, CartItem, CheckoutFormValues, Order, Product, ProductType, ProductCollection } from "../types";

const STORAGE_KEY = "stitch-ui-store";

// Orders are never persisted on the device: they contain the customer's name, phone and
// address, and are always reloaded from Supabase for the signed-in user.
type PersistedState = {
  cart: CartItem[];
  wishlist: string[];
  addresses: Address[];
};

type StoreContextValue = {
  products: Product[];
  cart: CartItem[];
  wishlist: string[];
  addresses: Address[];
  orders: Order[];
  cartCount: number;
  wishlistCount: number;
  cartSubtotal: number;
  cartDetailed: Array<{
    product: Product;
    size: string;
    quantity: number;
    unitPrice: number;
    unitMrpPrice: number | null;
    unitDiscountPercent: number | null;
    lineTotal: number;
    availableStock: number;
  }>;
  lastAdjustmentMessage: string | null;
  userId: string | null;
  isUserAuthenticated: boolean;
  isAdmin: boolean;
  authLoading: boolean;
  productsLoading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendEmailOtp: (email: string) => Promise<void>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ session: any; user: any }>;
  signOut: () => Promise<void>;
  addToCart: (productId: string, size: string, quantity?: number) => void;
  removeFromCart: (productId: string, size: string) => void;
  updateCartQuantity: (productId: string, size: string, quantity: number) => void;
  toggleWishlist: (productId: string) => void;
  addAddress: (address: Omit<Address, "id">) => void;
  placeOrder: (shipping: CheckoutFormValues) => Promise<Order | null>;
  confirmPayment: (orderId: string) => Order | null;
  refreshOrders: () => Promise<void>;
  getProductById: (productId: string) => Product | undefined;
  getProductsByType: (type: ProductType) => Product[];
  getProductsByCollection: (collection: ProductCollection) => Product[];
  getFeaturedProducts: () => Product[];
  getNewArrivals: () => Product[];
  searchProducts: (query: string) => Product[];
};

const StoreContext = createContext<StoreContextValue | undefined>(undefined);

function loadState(): PersistedState {
  const empty: PersistedState = { cart: [], wishlist: [], addresses: [] };
  if (typeof window === "undefined") {
    return empty;
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return empty;
    }
    // Older versions also stored `orders` here; it is ignored and dropped on the next save.
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      cart: Array.isArray(parsed.cart) ? parsed.cart : [],
      wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
      addresses: Array.isArray(parsed.addresses) ? parsed.addresses : [],
    };
  } catch {
    return empty;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(true);
  const [variantIdByProductAndSize, setVariantIdByProductAndSize] = useState<
    Record<string, Record<string, string>>
  >({});
  const [lastAdjustmentMessage, setLastAdjustmentMessage] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const isPlacingOrderRef = useRef(false);
  // Remembers the last unfinished checkout attempt so a retry (after a timeout,
  // network error or second click) reuses the same idempotency key and address
  // instead of creating a duplicate order. Cleared once an order succeeds.
  const pendingCheckoutRef = useRef<{
    fingerprint: string;
    idempotencyKey: string;
    addressId: string | null;
  } | null>(null);

  useEffect(() => {
    const state = loadState();
    setCart(state.cart);
    setWishlist(state.wishlist);
    setAddresses(state.addresses);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") {
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cart, wishlist, addresses }));
    } catch {
      // Storage can be full or blocked (private mode); the store still works in memory.
    }
  }, [addresses, cart, hydrated, wishlist]);

  // Personal data of the previous user must not stay on a shared device after sign-out.
  const clearPersonalData = useCallback(() => {
    setOrders([]);
    setAddresses([]);
    pendingCheckoutRef.current = null;
  }, []);

  useEffect(() => {
    let subscription: { unsubscribe: () => void } | null = null;

    const initAuth = async () => {
      try {
        const currentUser = await getCurrentUser();
        setUserId(currentUser?.id ?? null);
        setIsAdmin(currentUser?.role === "admin");
        setAuthLoading(false);

        const authSubscription = supabase.auth.onAuthStateChange(async (_, session) => {
          if (session?.user?.id) {
            setUserId(session.user.id);
            // Re-fetch user role on auth state change
            const user = await getCurrentUser();
            setIsAdmin(user?.role === "admin");
          } else {
            setUserId(null);
            setIsAdmin(false);
            clearPersonalData();
          }
        });
        subscription = authSubscription.data.subscription;
      } catch {
        setUserId(null);
        setIsAdmin(false);
        setAuthLoading(false);
      }
    };

    initAuth();

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const data = await productService.getAllProducts();
      const variantIndex: Record<string, Record<string, string>> = {};

      const mappedProducts: Product[] = data
        .filter((product) => product.variants.length > 0)
        .map((p) => ({
          id: p.id,
          name: p.name,
          price: p.price,
          mrpPrice: p.mrpPrice,
          discount_percent: p.discountPercent,
          images: p.images,
          media: p.media,
          product_type: p.product_type as ProductType,
          product_collection: p.product_collection as ProductCollection,
          is_returnable: p.is_returnable,
          return_policy_note: p.return_policy_note || undefined,
          max_per_order: p.maxPerOrder,
          sizes: p.variants.map((v) => v.name),
          description: p.description || "",
          tag: p.isFeatured ? "Featured" : p.isNew ? "New Arrival" : "Signature",
          variantStock: p.variants.reduce((acc, v) => ({ ...acc, [v.name]: v.stock }), {}),
          variantPrices: p.variants.reduce((acc, v) => ({ ...acc, [v.name]: v.price }), {}),
          variantMrpPrices: p.variants.reduce(
            (acc, v) => ({ ...acc, [v.name]: v.mrpPrice }),
            {},
          ),
          variantDiscountPercents: p.variants.reduce(
            (acc, v) => ({ ...acc, [v.name]: v.discountPercent }),
            {},
          ),
          featured: p.isFeatured,
          newArrival: p.isNew,
        }));

      data.forEach((product) => {
        if (product.variants.length === 0) {
          return;
        }

        variantIndex[product.id] = {};
        product.variants.forEach((variant) => {
          variantIndex[product.id][variant.name] = variant.id;
        });
      });

      setVariantIdByProductAndSize(variantIndex);
      setProducts(mappedProducts);
    } catch (error) {
      console.error("Failed to load products from Supabase", error);
      setProducts([]);
      setVariantIdByProductAndSize({});
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();

    const channel = supabase
      .channel("storefront-products")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => void loadProducts(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "product_variants" },
        () => void loadProducts(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "inventory" },
        () => void loadProducts(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "product_images" },
        () => void loadProducts(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadProducts]);

  const refreshOrders = useCallback(async () => {
    if (!userId) return;
    const data = await orderService.getCustomerOrders(userId);
    setOrders(data);
  }, [userId]);

  useEffect(() => {
    const loadOrders = async () => {
      try {
        await refreshOrders();
      } catch (error) {
        console.error("Failed to load customer orders", error);
      }
    };

    void loadOrders();
  }, [refreshOrders]);

  const cartDetailed = useMemo(
    () =>
      cart.flatMap((item) => {
        const product = products.find((entry) => entry.id === item.productId);
        if (!product) {
          return [];
        }

        const unitPrice = product.variantPrices?.[item.size] ?? product.price;
        const unitMrpPrice = product.variantMrpPrices?.[item.size] ?? product.mrpPrice ?? null;
        const unitDiscountPercent = product.variantDiscountPercents?.[item.size] ?? product.discount_percent ?? null;

        return [
          {
            product,
            size: item.size,
            quantity: item.quantity,
            unitPrice,
            unitMrpPrice,
            unitDiscountPercent,
            lineTotal: item.quantity * unitPrice,
            availableStock: product.variantStock?.[item.size] ?? 0,
          },
        ];
      }),
    [cart, products],
  );

  const cartSubtotal = cartDetailed.reduce((sum, item) => sum + item.lineTotal, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const isUserAuthenticated = Boolean(userId);

  const signIn = async (email: string, password: string) => {
    await signInWithEmail(email, password);
    const user = await getCurrentUser();
    setUserId(user?.id ?? null);
  };

  const sendOtp = async (email: string) => {
    await sendEmailOtp(email);
  };

  const verifyOtp = async (email: string, token: string) => {
    await verifyEmailOtp(email, token);
    const user = await getCurrentUser();
    setUserId(user?.id ?? null);
  };

  const googleSignIn = async () => {
    await signInWithGoogle();
  };

  const signUp = async (email: string, password: string) => {
    const data = await signUpWithEmail(email, password);
    if (data.session) {
      const user = await getCurrentUser();
      setUserId(user?.id ?? null);
    }
    return data;
  };

  const signOut = async () => {
    await signOutCurrentUser();
    setUserId(null);
    clearPersonalData();
  };

  const showAdjustment = (message: string) => {
    setLastAdjustmentMessage(message);
    window.setTimeout(() => setLastAdjustmentMessage(null), 3000);
  };

  // Highest quantity allowed for one cart line: available stock of that size, and the
  // product's per-order limit (shared by all its sizes). The server enforces both again.
  const maxQuantityFor = (current: CartItem[], productId: string, size: string) => {
    const product = products.find((p) => p.id === productId);
    const stock = product?.variantStock?.[size] ?? 0;
    const limit = product?.max_per_order ?? null;
    if (!limit) return { max: stock, limitedBy: "stock" as const };
    const otherSizes = current
      .filter((item) => item.productId === productId && item.size !== size)
      .reduce((sum, item) => sum + item.quantity, 0);
    const remaining = Math.max(limit - otherSizes, 0);
    return remaining < stock
      ? { max: remaining, limitedBy: "limit" as const, limit }
      : { max: stock, limitedBy: "stock" as const };
  };

  const limitMessage = (allowed: ReturnType<typeof maxQuantityFor>) =>
    allowed.limitedBy === "limit"
      ? `You can order at most ${allowed.limit} of this product per order.`
      : "Quantity adjusted to available stock.";

  const addToCart = (productId: string, size: string, quantity = 1) => {
    setCart((current) => {
      const allowed = maxQuantityFor(current, productId, size);
      const existing = current.find(
        (item) => item.productId === productId && item.size === size,
      );
      const wanted = (existing?.quantity ?? 0) + quantity;
      const newQty = Math.min(wanted, allowed.max);

      if (newQty < wanted && allowed.max > 0) {
        showAdjustment(limitMessage(allowed));
      }

      if (!existing) {
        if (newQty <= 0) {
          if (allowed.limitedBy === "limit") showAdjustment(limitMessage(allowed));
          return current;
        }
        return [...current, { productId, size, quantity: newQty }];
      }

      return current.map((item) =>
        item.productId === productId && item.size === size ? { ...item, quantity: Math.max(newQty, 1) } : item,
      );
    });
  };

  const removeFromCart = (productId: string, size: string) => {
    setCart((current) =>
      current.filter((item) => !(item.productId === productId && item.size === size)),
    );
  };

  const updateCartQuantity = (productId: string, size: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId, size);
      return;
    }

    setCart((current) => {
      const allowed = maxQuantityFor(current, productId, size);
      return current.map((item) => {
        if (item.productId === productId && item.size === size) {
          if (quantity > allowed.max) {
            showAdjustment(limitMessage(allowed));
            return { ...item, quantity: Math.max(allowed.max, 1) };
          }
          return { ...item, quantity };
        }
        return item;
      });
    });
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
  };

  const addAddress = (address: Omit<Address, "id">) => {
    setAddresses((current) => [
      ...current.map((entry) => ({ ...entry, isDefault: false })),
      { ...address, id: `addr-${Date.now()}` },
    ]);
  };

  const placeOrder = async (shippingDetails: CheckoutFormValues) => {
    if (isPlacingOrderRef.current) {
      console.warn("[StoreContext] Order placement already in progress.");
      return null;
    }

    if (!userId) {
      throw new Error("You must be signed in to place an order");
    }

    if (cart.length === 0) {
      return null;
    }

    isPlacingOrderRef.current = true;
    try {
      // Same user + cart + contact details = same checkout attempt. Reuse its key so the
      // server returns the already-created order instead of inserting a second one.
      const fingerprint = JSON.stringify({
        userId,
        cart: [...cart]
          .map((item) => [item.productId, item.size, item.quantity])
          .sort((a, b) => String(a).localeCompare(String(b))),
        shipping: shippingDetails,
      });

      let pending = pendingCheckoutRef.current;
      if (!pending || pending.fingerprint !== fingerprint) {
        pending = {
          fingerprint,
          idempotencyKey:
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
          addressId: null,
        };
        pendingCheckoutRef.current = pending;
      }

      const idempotencyKey = pending.idempotencyKey;
      if (!pending.addressId) {
        pending.addressId = await orderService.createAddressForCheckout(userId, shippingDetails);
      }
      const addressId = pending.addressId;

      const orderItems: Array<{ product_id: string; variant_id: string; quantity: number }> = cart.map(
        (item) => {
          const variantId = variantIdByProductAndSize[item.productId]?.[item.size];
          if (!variantId) {
            throw new Error(
              "One or more cart variants are invalid. Please remove and re-add items.",
            );
          }

          return {
            product_id: item.productId,
            variant_id: variantId,
            quantity: item.quantity,
          };
        },
      );

      const result = await orderService.createOrder(
        userId,
        addressId,
        "cod",
        orderItems,
        idempotencyKey,
      );

      const shippingCost = 0;
      const orderSubtotal = Number(result.totalAmount);

      const order: Order = {
        id: result.orderId,
        items: cart,
        shipping: shippingDetails,
        subtotal: orderSubtotal,
        shippingCost,
        total: orderSubtotal + shippingCost,
        orderStatus: "pending",
        paymentStatus: "cod",
        createdAt: new Date().toISOString(),
      };

      pendingCheckoutRef.current = null;
      setOrders((current) => [order, ...current.filter((entry) => entry.id !== order.id)]);
      setCart([]);

      return order;
    } finally {
      isPlacingOrderRef.current = false;
    }
  };

  const confirmPayment = (orderId: string) => {
    let updated: Order | null = null;

    setOrders((current) =>
      current.map((order) => {
        if (order.id !== orderId) {
          return order;
        }

        updated = {
          ...order,
          orderStatus: "confirmed",
          paymentStatus: "paid",
        };
        return updated;
      }),
    );
    setCart([]);
    return updated;
  };

  const getProductById = (productId: string) =>
    products.find((product) => product.id === productId);
    
  const getProductsByType = (type: ProductType) =>
    products.filter((product) => product.product_type === type);

  const getProductsByCollection = (collection: ProductCollection) =>
    products.filter((product) => product.product_collection === collection);

  const getFeaturedProducts = () => products.filter((product) => product.featured);
  const getNewArrivals = () => products.filter((product) => product.newArrival);
  const searchProducts = (query: string) => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return [];
    }

    return products.filter((product) =>
      [product.name, product.product_type, product.product_collection, product.description, product.tag]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  };

  return (
    <StoreContext.Provider
      value={{
        products,
        cart,
        wishlist,
        addresses,
        orders,
        cartCount,
        wishlistCount: wishlist.length,
        cartSubtotal,
        cartDetailed,
        lastAdjustmentMessage,
        userId,
        isUserAuthenticated,
        isAdmin,
        authLoading,
        productsLoading,
        signInWithEmail: signIn,
        sendEmailOtp: sendOtp,
        verifyEmailOtp: verifyOtp,
        signInWithGoogle: googleSignIn,
        signUpWithEmail: signUp,
        signOut,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        toggleWishlist,
        addAddress,
        placeOrder,
        confirmPayment,
        refreshOrders,
        getProductById,
        getProductsByType,
        getProductsByCollection,
        getFeaturedProducts,
        getNewArrivals,
        searchProducts,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return context;
}
