import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import "./ProviderDashboard.css";
import Logo from "../../assets/Kaamdaar_Primary_Logo_400x137.png";

const initialBookings = [
  {
    id: "KD-1024",
    customer: "Rahul Sharma",
    phone: "+91 98765 43210",
    service: "Plumbing",
    address: "Vaishali Nagar, Jaipur, Rajasthan",
    date: "Today, 12:30 PM",
    amount: "₹499",
    expiresIn: 40,
    status: "New request",
  },
  {
    id: "KD-1025",
    customer: "Priya Mehta",
    phone: "+91 98765 12345",
    service: "Bathroom Cleaning",
    address: "Mansarovar, Jaipur, Rajasthan",
    date: "Today, 1:00 PM",
    amount: "₹699",
    expiresIn: 40,
    status: "New request",
  },
];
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
  const [bookings, setBookings] = useState(initialBookings);
  const [missedBookings, setMissedBookings] = useState([]);
  const [topups, setTopups] = useState([]);
  const [providerUser, setProviderUser] = useState(readProviderUser);
  useEffect(() => {
    const syncProvider = () => setProviderUser(readProviderUser());
    window.addEventListener("kaamdaar-provider-profile-updated", syncProvider);
    return () =>
      window.removeEventListener(
        "kaamdaar-provider-profile-updated",
        syncProvider,
      );
  }, []);
  const providerName =
    providerUser.providerProfile?.display_name ||
    providerUser.providerProfile?.business_name ||
    providerUser.name ||
    providerUser.fullName ||
    "Provider";
  const providerInitials = getInitials(providerName);
  const activePage =
    navItems.find(([key, , , path]) => location.pathname === path)?.[0] ||
    "overview";
  const pageTitle =
    navItems.find(([key]) => key === activePage)?.[2] || "Overview";
  useEffect(() => {
    const timer = setInterval(
      () =>
        setBookings((current) => {
          const updated = current.map((b) => ({
            ...b,
            expiresIn: b.expiresIn - 1,
          }));
          const expired = updated.filter((b) => b.expiresIn <= 0);
          if (expired.length)
            setMissedBookings((old) => [
              ...expired.map((b) => ({ ...b, status: "Expired" })),
              ...old,
            ]);
          return updated.filter((b) => b.expiresIn > 0);
        }),
      1000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(timeout);
  }, [toast]);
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
  function respondToBooking(id, decision) {
    const selected = bookings.find((b) => b.id === id);
    if (!selected) return;
    setBookings((current) => current.filter((b) => b.id !== id));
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
  function logout() {
    localStorage.removeItem("isLoggedIn");
    localStorage.removeItem("accessToken");
    localStorage.removeItem("userPhone");
    localStorage.removeItem("customer");
    localStorage.removeItem("providerUser");
    navigate("/login", { replace: true });
  }
  const context = useMemo(
    () => ({
      bookings,
      missedBookings,
      topups,
      alertsEnabled,
      enableAlerts,
      respondToBooking,
      requestTopup,
      navigatePage: (key) => navigate(`/dashboard/${key}`),
    }),
    [bookings, missedBookings, topups, alertsEnabled],
  );
  return (
    <div className="kp-shell">
      <header className="kp-topbar">
        <div className="kp-brand-wrap">
          <span className="navbar__logo-icon">
            <img
              src={Logo}
              alt="Kaamdaar Logo"
              style={{ height: "54px", width: "190px", objectFit: "contain" }}
            />
          </span>
        </div>
        <div className="kp-top-actions">
          <span className="kp-live">
            <i /> Live sync
          </span>
          <button
            className={`kp-alert-btn ${alertsEnabled ? "is-enabled" : ""}`}
            onClick={enableAlerts}
          >
            <span>♧</span> {alertsEnabled ? "Alerts enabled" : "Enable alerts"}
          </button>
          <button
            className="kp-icon-btn"
            title="Refresh"
            onClick={() => setToast("Dashboard refreshed.")}
          >
            ↻
          </button>
          <button className="kp-icon-btn" title="Logout" onClick={logout}>
            ⇥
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
            <div className="kp-date-chip">
              ◷ &nbsp; Monday, 14 December 2026
            </div>
          </div>
          <Outlet context={context} />
        </main>
      </div>
      {toast && <div className="kp-toast">✓ &nbsp; {toast}</div>}
    </div>
  );
}
