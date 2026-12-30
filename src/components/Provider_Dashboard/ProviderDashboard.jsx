import { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import "./ProviderDashboard.css";
import Logo from "../../assets/Kaamdaar_Primary_Logo_400x137.png";

import { logoutCurrentSession, getAccessToken } from "../../api/api.js";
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

export default function ProviderDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [toast, setToast] = useState("");

  const [bookings, setBookings] = useState([]);
  const [missedBookings, setMissedBookings] = useState([]);
  const [topups, setTopups] = useState([]);

  const [bookingOffers, setBookingOffers] = useState([]);

  const [providerUser, setProviderUser] = useState(readProviderUser);
  const [loggingOut, setLoggingOut] = useState(false);

  // Sync provider profile changes.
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

  const providerName =
    providerUser.providerProfile?.display_name ||
    providerUser.providerProfile?.business_name ||
    providerUser.name ||
    providerUser.fullName ||
    "Provider";

  const providerInitials = getInitials(providerName);

  const activePage =
    navItems.find(([, , , path]) => location.pathname === path)?.[0] ||
    "overview";

  const pageTitle =
    navItems.find(([key]) => key === activePage)?.[2] || "Overview";

  // Receive new booking offers.
  const handleBookingOffer = useCallback((offer) => {
    if (!offer || typeof offer !== "object") {
      console.error("Invalid booking offer received:", offer);
      return;
    }

    console.log("New booking offer received:", offer);

    setBookingOffers((current) => {
      // Avoid duplicate offers when the same event is received again.
      if (
        offer.offerId &&
        current.some((item) => item.offerId === offer.offerId)
      ) {
        return current;
      }

      return [offer, ...current];
    });

    setToast("New booking request received.");
  }, []);

  // Remove an offer when the backend closes it.
  const handleBookingOfferClosed = useCallback((closedOffer) => {
    if (!closedOffer?.offerId) {
      console.warn("Booking offer closed without offerId:", closedOffer);
      return;
    }

    console.log("Booking offer closed:", closedOffer);

    setBookingOffers((current) =>
      current.filter((offer) => offer.offerId !== closedOffer.offerId),
    );
  }, []);

  // Connect while the authenticated dashboard is mounted.
  const { isConnected, socketError } = useProviderSocket({
    enabled: Boolean(getAccessToken()) && !loggingOut,
    onBookingOffer: handleBookingOffer,
    onBookingOfferClosed: handleBookingOfferClosed,
  });

  // Dashboard owns the shared socket lifecycle.
  //   useEffect(() => {
  //     return () => {
  //       disconnectSocket();
  //     };
  //   }, []);

  // Booking countdown (currently no demo bookings).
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

  // Toast auto-dismiss.
  useEffect(() => {
    if (!toast) return;

    const timeout = setTimeout(() => setToast(""), 2800);

    return () => clearTimeout(timeout);
  }, [toast]);

  // Enable browser notifications.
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

  // Respond to existing demo booking.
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

  // Request wallet top-up.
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

  // Logout current authenticated session.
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
      localStorage.removeItem("accessToken");
      localStorage.removeItem("isLoggedIn");
      localStorage.removeItem("userPhone");
      localStorage.removeItem("customer");
      localStorage.removeItem("providerUser");
      localStorage.removeItem("profileImage");

      // This event triggers disconnectSocket() in socket.js.
      window.dispatchEvent(new Event("kaamdaar-auth-change"));
      window.dispatchEvent(new Event("kaamdaar-profile-image-change"));
      window.dispatchEvent(new Event("kaamdaar-auth-cleared"));

      navigate("/login", { replace: true });
    }
  }

  // Shared state and handlers for dashboard child pages.
  const context = useMemo(
    () => ({
      bookings,
      missedBookings,
      topups,

      bookingOffers,

      isSocketConnected: isConnected,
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
      isConnected,
      socketError,
      alertsEnabled,
      navigate,
    ],
  );

  return (
    <div className="kp-shell">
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
          <span
            className={`kp-live ${
              isConnected ? "is-connected" : "is-disconnected"
            }`}
            title={
              socketError ||
              (isConnected ? "Socket connected" : "Socket disconnected")
            }
          >
            <i />
            {isConnected
              ? "Live sync"
              : socketError
                ? "Connection issue"
                : "Connecting..."}
          </span>

          <button
            className={`kp-alert-btn ${alertsEnabled ? "is-enabled" : ""}`}
            onClick={enableAlerts}
            disabled={loggingOut}
          >
            <span>♧</span> {alertsEnabled ? "Alerts enabled" : "Enable alerts"}
          </button>

          <button
            className="kp-icon-btn"
            title="Refresh"
            onClick={() => setToast("Dashboard refreshed.")}
            disabled={loggingOut}
          >
            ↻
          </button>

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

      <div className="kp-layout">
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

                {key === "bookings" && bookings.length > 0 && (
                  <b className="kp-nav-count">{bookings.length}</b>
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
