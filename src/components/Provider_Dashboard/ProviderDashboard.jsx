import { useCallback, useEffect, useMemo, useState } from "react";

import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import "./ProviderDashboard.css";
import Logo from "../../assets/Kaamdaar_Primary_Logo_400x137.png";

import {
  API_ROUTES,
  apiRequest,
  logoutCurrentSession,
  getAccessToken,
} from "../../api/api.js";

import { disconnectSocket } from "../../socket/socket.js";
import useProviderSocket from "../../socket/useProviderSocket.js";

const navItems = [
  ["overview", "▦", "Overview", "/dashboard/overview"],
  ["bookings", "▣", "Bookings", "/dashboard/bookings"],
  ["missed", "◷", "Missed Bookings", "/dashboard/missed"],
  ["wallet", "₹", "Wallet & Payments", "/dashboard/wallet"],
  ["reviews", "☆", "Reviews", "/dashboard/reviews"],
  ["profile", "♙", "Profile", "/dashboard/profile"],
];

// ===================
// HELPER FUNCTIONS
// ===================

function readProviderUser() {
  try {
    return JSON.parse(
      localStorage.getItem("providerUser") ||
        localStorage.getItem("customer") ||
        "{}",
    );
  } catch {
    return {};
  }
}

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (!parts.length) return "P";

  return parts.length === 1
    ? parts[0].slice(0, 2).toUpperCase()
    : `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

// Calculate remaining offer time from backend expiry.
function getOfferRemainingSeconds(offer) {
  if (offer?.expiresAt) {
    const expiryTime = new Date(offer.expiresAt).getTime();

    if (Number.isFinite(expiryTime)) {
      return Math.max(0, Math.ceil((expiryTime - Date.now()) / 1000));
    }
  }

  return Math.max(0, Number(offer?.acceptanceWindowSeconds) || 0);
}

// Normalize backend booking-offer fields for frontend use.
function normalizeBookingOffer(offer = {}) {
  const offerId = offer.offerId || offer.offer_id || offer._id;
  const expiresAt = offer.expiresAt || offer.expires_at;

  const service =
    offer.service && typeof offer.service === "object" ? offer.service : {};

  return {
    ...offer,

    offerId: offerId ? String(offerId) : "",
    id: offerId ? String(offerId) : "",

    expiresAt,

    status: offer.status || offer.offer_status || "PENDING",

    serviceName:
      offer.serviceName ||
      service.subservice_name ||
      service.service_name ||
      service.category_name ||
      (typeof offer.service === "string" ? offer.service : "Service request"),

    customerName: offer.customerName || offer.customer?.name || "Customer",

    expiresIn: getOfferRemainingSeconds({
      ...offer,
      expiresAt,
    }),
  };
}

// ====================
// PROVIDER DASHBOARD
// ====================

export default function ProviderDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  // --------------------------
  // LOCAL STATES
  // --------------------------

  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [toast, setToast] = useState("");

  const [bookings, setBookings] = useState([]);
  const [missedBookings, setMissedBookings] = useState([]);
  const [topups, setTopups] = useState([]);

  // Live booking offers received from backend Socket.IO.
  const [bookingOffers, setBookingOffers] = useState([]);
  const [offerActionId, setOfferActionId] = useState(null);

  const [providerUser, setProviderUser] = useState(readProviderUser);
  const [loggingOut, setLoggingOut] = useState(false);

  // ----------------------------------------------------
  // SYNC PROVIDER PROFILE CHANGES
  // ----------------------------------------------------

  useEffect(() => {
    const syncProvider = () => {
      setProviderUser(readProviderUser());
    };

    window.addEventListener("kaamdaar-provider-profile-updated", syncProvider);

    return () => {
      window.removeEventListener(
        "kaamdaar-provider-profile-updated",
        syncProvider,
      );
    };
  }, []);

  // ----------------------------------------------------
  // PROVIDER DETAILS
  // ----------------------------------------------------

  const providerName =
    providerUser.providerProfile?.display_name ||
    providerUser.providerProfile?.business_name ||
    providerUser.name ||
    providerUser.fullName ||
    "Provider";

  const providerInitials = getInitials(providerName);

  // ----------------------------------------------------
  // ACTIVE PAGE
  // ----------------------------------------------------

  const activePage =
    navItems.find(([, , , path]) => location.pathname === path)?.[0] ||
    "overview";

  const pageTitle =
    navItems.find(([key]) => key === activePage)?.[2] || "Overview";

  // ======================================================
  // LIVE BOOKING SOCKET EVENT HANDLERS
  // ======================================================

  // ----------------------------------------------------
  // 1. RECEIVE NEW BOOKING OFFER
  // ----------------------------------------------------

  const handleBookingOffer = useCallback(
    (offer) => {
      console.log("New booking offer received:", offer);

      const newOffer = normalizeBookingOffer(offer);

      if (!newOffer.offerId) {
        console.warn("Invalid booking offer received:", offer);
        return;
      }

      // Prevent duplicate offers.
      setBookingOffers((currentOffers) => {
        const existingOffer = currentOffers.some(
          (item) => item.offerId === newOffer.offerId,
        );

        if (existingOffer) {
          return currentOffers.map((item) =>
            item.offerId === newOffer.offerId
              ? {
                  ...item,
                  ...newOffer,
                }
              : item,
          );
        }

        return [newOffer, ...currentOffers];
      });

      setToast("New booking request received!");

      // Browser notification, only if permission was granted.
      if (
        alertsEnabled &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification("New Kaamdaar Booking Request", {
          body: `${
            newOffer.serviceName || "Service"
          } request received. Please check your dashboard.`,
        });
      }
    },
    [alertsEnabled],
  );

  // ----------------------------------------------------
  // 2. BOOKING OFFER CLOSED
  // ----------------------------------------------------

  const handleBookingOfferClosed = useCallback((data) => {
    console.log("Booking offer closed:", data);

    if (!data?.offerId) {
      console.warn("Invalid closed booking offer:", data);
      return;
    }

    const closedStatus = data.status || "CLOSED";

    setBookingOffers((currentOffers) =>
      currentOffers.map((offer) =>
        offer.offerId === data.offerId
          ? {
              ...offer,
              status: closedStatus,
              closeMessage: data.message || "",
              closeReason: data.reason || "",
              expiresIn: 0,
            }
          : offer,
      ),
    );

    setToast(data.message || "This booking offer is no longer available.");
  }, []);

  // ----------------------------------------------------
  // 3. BOOKING OFFER ACCEPTED
  // ----------------------------------------------------

  const handleBookingOfferAccepted = useCallback((data) => {
    console.log("Booking offer accepted:", data);

    if (!data?.offerId) {
      console.warn("Invalid accepted booking offer:", data);
      return;
    }

    setBookingOffers((currentOffers) =>
      currentOffers.map((offer) =>
        offer.offerId === data.offerId
          ? {
              ...offer,
              status: "ACCEPTED",
              expiresIn: 0,
              acceptedAt: new Date().toISOString(),
            }
          : offer,
      ),
    );

    setToast(data.message || "Booking offer accepted successfully.");
  }, []);

  // ======================================================
  // PROVIDER SOCKET CONNECTION
  // ======================================================

  const { isConnected, isReady, socketError } = useProviderSocket({
    enabled: Boolean(getAccessToken()) && !loggingOut,

    // Incoming backend booking events.
    onBookingOffer: handleBookingOffer,
    onBookingOfferClosed: handleBookingOfferClosed,
    onBookingOfferAccepted: handleBookingOfferAccepted,
  });

  // ======================================================
  // BOOKING OFFER COUNTDOWN
  // ======================================================

  useEffect(() => {
    const timer = setInterval(() => {
      setBookingOffers((currentOffers) =>
        currentOffers.map((offer) => {
          if (offer.status !== "PENDING") return offer;

          const remaining = getOfferRemainingSeconds(offer);

          return {
            ...offer,
            expiresIn: remaining,
            status: remaining <= 0 ? "EXPIRED" : "PENDING",
          };
        }),
      );
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // ======================================================
  // FETCH EXISTING PENDING BOOKING OFFERS
  // ======================================================

  const fetchBookingOffers = useCallback(async (signal) => {
    try {
      const response = await apiRequest(API_ROUTES.provider.bookingOffers, {
        method: "GET",
        signal,
      });

      const rows = Array.isArray(response?.data)
        ? response.data
        : Array.isArray(response?.data?.offers)
          ? response.data.offers
          : [];

          console.log("Response of the get provider booking Offer's", rows);

      const incoming = rows
        .map(normalizeBookingOffer)
        .filter((offer) => offer.offerId)
        .map((offer) => ({
          ...offer,
          status: getOfferRemainingSeconds(offer) > 0 ? "PENDING" : "EXPIRED",
        }));

      setBookingOffers((current) => {
        // Preserve socket offers that may arrive while this GET is in flight.
        const merged = new Map(current.map((offer) => [offer.offerId, offer]));

        incoming.forEach((offer) => {
          merged.set(offer.offerId, offer);
        });

        return [...merged.values()];
      });
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Unable to fetch booking offers:", error);

        setToast(error.message || "Unable to load booking offers.");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetchBookingOffers(controller.signal);

    return () => controller.abort();
  }, [fetchBookingOffers]);

  // ======================================================
  // ACCEPT / REJECT BOOKING OFFER
  // ======================================================

  const respondToBookingOffer = useCallback(
    async (offerId, decision) => {
      if (!offerId || offerActionId) return;

      const selected = bookingOffers.find((offer) => offer.offerId === offerId);

      if (!selected || selected.status !== "PENDING") return;

      setOfferActionId(offerId);

      try {
        const endpoint =
          decision === "accept"
            ? API_ROUTES.provider.acceptBookingOffer(offerId)
            : API_ROUTES.provider.rejectBookingOffer(offerId);

        const response = await apiRequest(endpoint, {
          method: "PATCH",
          ...(decision === "reject" ? { body: {} } : {}),
        });

        setBookingOffers((current) =>
          current.map((offer) =>
            offer.offerId === offerId
              ? {
                  ...offer,
                  status: decision === "accept" ? "ACCEPTED" : "REJECTED",
                  expiresIn: 0,
                }
              : offer,
          ),
        );

        setToast(
          response.message ||
            (decision === "accept"
              ? "Booking accepted successfully."
              : "Booking offer rejected."),
        );

        if (decision === "accept" && response.data) {
          window.dispatchEvent(
            new CustomEvent("kaamdaar-provider-availability-updated", {
              detail: {
                isOnline: response.data.is_online,
                isAcceptingBookings: response.data.is_accepting_bookings,
              },
            }),
          );
        }
      } catch (error) {
        console.error(`Unable to ${decision} booking offer:`, error);

        setToast(error.message || `Unable to ${decision} booking offer.`);

        if (
          [
            "OFFER_EXPIRED",
            "OFFER_NO_LONGER_AVAILABLE",
            "BOOKING_NO_LONGER_AVAILABLE",
            "OFFER_ALREADY_RESPONDED",
          ].includes(error.code)
        ) {
          setBookingOffers((current) =>
            current.map((offer) =>
              offer.offerId === offerId
                ? {
                    ...offer,
                    status: "CLOSED",
                    expiresIn: 0,
                  }
                : offer,
            ),
          );
        }
      } finally {
        setOfferActionId(null);
      }
    },
    [bookingOffers, offerActionId],
  );

  const acceptBookingOffer = useCallback(
    (offerId) => respondToBookingOffer(offerId, "accept"),
    [respondToBookingOffer],
  );

  const rejectBookingOffer = useCallback(
    (offerId) => respondToBookingOffer(offerId, "reject"),
    [respondToBookingOffer],
  );

  // ======================================================
  // EXISTING DEMO BOOKING COUNTDOWN
  // ======================================================

  useEffect(() => {
    const timer = setInterval(() => {
      setBookings((current) => {
        const updated = current.map((booking) => ({
          ...booking,
          expiresIn: booking.expiresIn - 1,
        }));

        const expired = updated.filter((booking) => booking.expiresIn <= 0);

        if (expired.length) {
          setMissedBookings((old) => [
            ...expired.map((booking) => ({
              ...booking,
              status: "Expired",
            })),
            ...old,
          ]);
        }

        return updated.filter((booking) => booking.expiresIn > 0);
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // ======================================================
  // TOAST AUTO DISMISS
  // ======================================================

  useEffect(() => {
    if (!toast) return;

    const timeout = setTimeout(() => {
      setToast("");
    }, 2800);

    return () => clearTimeout(timeout);
  }, [toast]);

  // ======================================================
  // ENABLE BROWSER NOTIFICATIONS
  // ======================================================

  async function enableAlerts() {
    if (!("Notification" in window)) {
      setToast("This browser does not support desktop notifications.");
      return;
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {
      setAlertsEnabled(true);

      new Notification("KaamDaar Pro", {
        body: "Booking alerts are now enabled.",
      });

      setToast("Booking alerts enabled successfully.");
    } else {
      setAlertsEnabled(false);

      setToast("Please allow notifications in your browser settings.");
    }
  }

  // ======================================================
  // RESPOND TO EXISTING DEMO BOOKING
  // ======================================================

  function respondToBooking(id, decision) {
    const selected = bookings.find((booking) => booking.id === id);

    if (!selected) return;

    setBookings((current) => current.filter((booking) => booking.id !== id));

    if (decision === "accept") {
      localStorage.setItem(
        "kaamdaarAccepted",
        String(Number(localStorage.getItem("kaamdaarAccepted") || 0) + 1),
      );

      setToast(`${id} accepted. Waiting for server assignment confirmation.`);
    } else {
      setMissedBookings((current) => [
        { ...selected, status: "Rejected" },
        ...current,
      ]);

      setToast(`${id} rejected.`);
    }
  }

  // ======================================================
  // REQUEST WALLET TOP-UP
  // ======================================================

  function requestTopup(event, amount) {
    event.preventDefault();

    setTopups((old) => [
      {
        id: `TOP-${Date.now().toString().slice(-5)}`,
        amount,
        method: "UPI",
        status: "Pending",
      },
      ...old,
    ]);

    setToast("Top-up request submitted (demo UI).");
  }

  // ======================================================
  // LOGOUT CURRENT AUTHENTICATED SESSION
  // ======================================================

  async function logout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const response = await logoutCurrentSession();

      if (response?.success) {
        console.log("Provider logged out successfully.");
      }
    } catch (error) {
      console.error("Backend logout request failed:", error);
    } finally {
      // Disconnect Socket.IO before clearing authentication.
      disconnectSocket();

      // Clear local authentication data.
      localStorage.removeItem("accessToken");
      localStorage.removeItem("isLoggedIn");
      localStorage.removeItem("userPhone");
      localStorage.removeItem("customer");
      localStorage.removeItem("providerUser");
      localStorage.removeItem("profileImage");

      // Notify application components.
      window.dispatchEvent(new Event("kaamdaar-auth-change"));
      window.dispatchEvent(new Event("kaamdaar-profile-image-change"));
      window.dispatchEvent(new Event("kaamdaar-auth-cleared"));

      navigate("/login", { replace: true });
    }
  }

  // ======================================================
  // DASHBOARD CHILD PAGE CONTEXT
  // ======================================================

  const context = useMemo(
    () => ({
      bookings,
      missedBookings,
      topups,

      // Live booking offers and response actions.
      bookingOffers,
      acceptBookingOffer,
      rejectBookingOffer,
      offerActionId,

      // Socket connection information.
      isSocketConnected: isConnected,
      isSocketReady: isReady,
      socketError,

      alertsEnabled,
      enableAlerts,
      respondToBooking,
      requestTopup,

      navigatePage: (key) => navigate(`/dashboard/${key}`),
    }),
    [
      bookings,
      missedBookings,
      topups,
      bookingOffers,
      acceptBookingOffer,
      rejectBookingOffer,
      offerActionId,
      isConnected,
      isReady,
      socketError,
      alertsEnabled,
      navigate,
    ],
  );

  // ======================================================
  // DASHBOARD UI
  // ======================================================

  return (
    <div className="kp-shell">
      {/* ================================================
          TOP HEADER
      ================================================ */}

      <header className="kp-topbar">
        <div className="kp-brand-wrap">
          <span className="navbar__logo-icon">
            <img
              src={Logo}
              alt="Kaamdaar Logo"
              style={{
                height: "54px",
                width: "190px",
                objectFit: "contain",
              }}
            />
          </span>
        </div>

        <div className="kp-top-actions">
          {/* SOCKET CONNECTION STATUS */}

          <span
            className={`kp-live ${
              isReady ? "is-connected" : "is-disconnected"
            }`}
            title={
              socketError ||
              (isReady
                ? "Provider room joined successfully"
                : isConnected
                  ? "Socket connected. Joining provider room..."
                  : "Socket disconnected")
            }
          >
            <i />

            {isReady
              ? "Live sync"
              : isConnected
                ? "Joining provider room..."
                : socketError
                  ? "Connection issue"
                  : "Connecting..."}
          </span>

          {/* NOTIFICATIONS */}

          <button
            className={`kp-alert-btn ${alertsEnabled ? "is-enabled" : ""}`}
            onClick={enableAlerts}
            disabled={loggingOut}
          >
            <span>♧</span> {alertsEnabled ? "Alerts enabled" : "Enable alerts"}
          </button>

          {/* REFRESH */}

          <button
            className="kp-icon-btn"
            title="Refresh"
            onClick={() => setToast("Dashboard refreshed.")}
            disabled={loggingOut}
          >
            ↻
          </button>

          {/* LOGOUT */}

          <button
            className="kp-icon-btn"
            title="Logout"
            onClick={logout}
            disabled={loggingOut}
          >
            {loggingOut ? "..." : "⇥"}
          </button>
        </div>
      </header>

      {/* ================================================
          DASHBOARD LAYOUT
      ================================================ */}

      <div className="kp-layout">
        {/* ==============================================
            SIDEBAR
        ============================================== */}

        <aside className="kp-sidebar">
          <div className="kp-side-label">WORKSPACE</div>

          <nav>
            {navItems.map(([key, icon, label, path]) => (
              <NavLink
                key={key}
                to={path}
                className={({ isActive }) =>
                  `kp-nav-item ${isActive ? "active" : ""}`
                }
              >
                <span className="kp-nav-icon">{icon}</span>

                <span>{label}</span>

                {key === "bookings" &&
                  bookingOffers.filter((offer) => offer.status === "PENDING")
                    .length > 0 && (
                    <b className="kp-nav-count">
                      {
                        bookingOffers.filter(
                          (offer) => offer.status === "PENDING",
                        ).length
                      }
                    </b>
                  )}
              </NavLink>
            ))}
          </nav>

          <div className="kp-sidebar-note">
            <strong>Provider workspace</strong>

            <p>
              Booking requests, work updates and customer verification will be
              handled through the provider workflow.
            </p>
          </div>

          <div className="kp-sidebar-footer">
            <span className="kp-avatar">{providerInitials}</span>

            <div className="kp-sidebar-identity">
              <b title={providerName}>{providerName}</b>

              <small>Provider account</small>
            </div>
          </div>
        </aside>

        {/* ==============================================
            MAIN CONTENT
        ============================================== */}

        <main className="kp-main">
          <div className="kp-page-heading">
            <div>
              <div className="kp-eyebrow">PROVIDER WORKSPACE</div>

              <h1>{pageTitle}</h1>

              <p>
                Welcome back! Here's what's happening with your service
                business.
              </p>
            </div>
          </div>

          <Outlet context={context} />
        </main>
      </div>

      {toast && <div className="kp-toast">✓ &nbsp; {toast}</div>}
    </div>
  );
}
