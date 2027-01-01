import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import "./Overview.css";

import {
  PanelHeader,
  EmptyState,
  StatCard,
  Info,
} from "../components/DashboardCommon";

import { API_ROUTES, apiRequest, getAccessToken } from "../../../api/api.js";

const PROVIDER_DASHBOARD_API = API_ROUTES.provider.dashboard;

// ======================================================
// BROWSER LOCATION HELPER
// ======================================================

const getCurrentBrowserLocation = () => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        reject(
          new Error(
            error.code === 1
              ? "Location permission denied. Please allow location access."
              : error.code === 3
                ? "Location request timed out. Please try again."
                : "Unable to retrieve your current location.",
          ),
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 15000,
      },
    );
  });
};

// ======================================================
// AVAILABILITY HELPERS
// ======================================================

// Convert backend availability response into frontend state.
// Supports both camelCase and snake_case response fields.

const getAvailabilityState = (data = {}) => ({
  isOnline: Boolean(data.isOnline ?? data.is_online),

  isAcceptingBookings: Boolean(
    data.isAcceptingBookings ?? data.is_accepting_bookings,
  ),
});

// ======================================================
// GO ONLINE API FLOW
// ======================================================

const goProviderOnline = async () => {
  const accessToken = getAccessToken();

  if (!accessToken) {
    throw new Error("Authentication required. Please login again.");
  }

  // STEP 1: Get current browser GPS location.

  const location = await getCurrentBrowserLocation();

  console.log("location", location);

  // STEP 2: Update provider location and H3 index.

  const locationResponse = await apiRequest(
    API_ROUTES.provider.updateLocation,
    {
      method: "PATCH",

      headers: {
        Authorization: `Bearer ${accessToken}`,
      },

      body: location,
    },
  );

  if (
    !locationResponse?.success ||
    locationResponse.code !== "PROVIDER_LOCATION_UPDATED"
  ) {
    throw new Error(
      locationResponse?.message || "Unable to update provider location.",
    );
  }

  // STEP 3: Activate provider availability.

  const availabilityResponse = await apiRequest(
    API_ROUTES.provider.availability,
    {
      method: "PATCH",

      headers: {
        Authorization: `Bearer ${accessToken}`,
      },

      body: {
        is_online: true,
      },
    },
  );

  if (
    !availabilityResponse?.success ||
    availabilityResponse.code !== "AVAILABILITY_UPDATED" ||
    !availabilityResponse.data
  ) {
    throw new Error(
      availabilityResponse?.message ||
        "Unable to activate provider availability.",
    );
  }

  return availabilityResponse.data;
};

// ======================================================
// FORMATTING HELPERS
// ======================================================

function formatCurrency(amount = 0, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function display(value, fallback = "Not available") {
  return value === undefined || value === null || value === ""
    ? fallback
    : value;
}

function formatDate(date) {
  if (!date) return "Date unavailable";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);

  if (!parts.length) return "P";

  return (
    parts.length === 1
      ? parts[0].slice(0, 2)
      : `${parts[0][0]}${parts[parts.length - 1][0]}`
  ).toUpperCase();
}

// ======================================================
// STATUS BADGE
// ======================================================

function StatusBadge({ status }) {
  const normalized = String(status || "UNKNOWN").toUpperCase();

  const tone = ["APPROVED", "COMPLETED", "ACCEPTED"].includes(normalized)
    ? "success"
    : ["REJECTED", "CANCELLED"].includes(normalized)
      ? "danger"
      : "warning";

  return (
    <span className={`kp-status-pill ${tone}`}>
      {normalized.replaceAll("_", " ")}
    </span>
  );
}

// ======================================================
// ACTIVITY CARD
// ======================================================

function getDisplayText(value, fallback = "") {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (typeof value === "object" && !Array.isArray(value)) {
    return (
      getDisplayText(value.name) ||
      getDisplayText(value.serviceName) ||
      getDisplayText(value.service_name) ||
      getDisplayText(value.title) ||
      fallback
    );
  }

  return fallback;
}

function getActivityServiceTitle(item) {
  const service = item.service;

  // Handle service as an object.
  if (service && typeof service === "object" && !Array.isArray(service)) {
    const serviceName =
      getDisplayText(service.name) ||
      getDisplayText(service.serviceName) ||
      getDisplayText(service.service_name);

    const subServiceName = getDisplayText(service.subService);

    if (serviceName && subServiceName) {
      return `${serviceName} - ${subServiceName}`;
    }

    if (serviceName || subServiceName) {
      return serviceName || subServiceName;
    }

    const categoryName = getDisplayText(service.category);

    if (categoryName) {
      return categoryName;
    }
  }

  // Handle service as a string or other supported fields.
  return (
    getDisplayText(item.serviceName) ||
    getDisplayText(item.service_name) ||
    getDisplayText(service) ||
    getDisplayText(item.bookingNumber) ||
    getDisplayText(item.booking_number) ||
    "Service request"
  );
}

function ActivityCard({ item }) {
  const title = getActivityServiceTitle(item);

  const customer =
    getDisplayText(item.customerName) ||
    getDisplayText(item.customer_name) ||
    getDisplayText(item.customer?.name);

  const status = getDisplayText(item.status || item.bookingStatus);

  const date =
    item.scheduledAt ||
    item.scheduled_at ||
    item.bookingDate ||
    item.createdAt ||
    item.created_at;

  return (
    <div className="kp-dashboard-activity-card">
      <div className="kp-dashboard-activity-info">
        <h4>{title}</h4>

        {customer && <p>Customer: {customer}</p>}

        {date && <p>{formatDate(date)}</p>}
      </div>

      {status && <StatusBadge status={status} />}
    </div>
  );
}

// ======================================================
// BOOKING OFFER CARD
// ======================================================

function BookingOfferCard({ offer, onAccept, onReject, actionLoading }) {
  const service = offer.service || {};
  const address = offer.address || {};

  const serviceTitle =
    offer.serviceName ||
    service.subservice_name ||
    service.service_name ||
    service.category_name ||
    "Service request";

  const addressText = [
    address.address_line1,
    address.address_line2,
    address.landmark,
    address.city,
    address.state,
    address.postal_code,
  ]
    .filter(Boolean)
    .join(", ");

  const amount =
    offer.provider_earning ?? Number(offer.provider_earning_paise) / 100;

  const currency = offer.currency || "INR";

  const remaining = Math.max(0, Number(offer.expiresIn) || 0);

  const busy = actionLoading === offer.offerId;

  return (
    <article
      key={offer.offerId}
      className="kp-dashboard-activity-card"
      style={{
        display: "block",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div className="kp-dashboard-activity-info">
          <h4>{serviceTitle}</h4>

          <p>
            Customer: {offer.customerName || offer.customer?.name || "Customer"}
          </p>

          {offer.booking_number && <p>Booking: {offer.booking_number}</p>}

          {addressText && <p>Location: {addressText}</p>}

          {offer.distance_km !== undefined && (
            <p>Distance: {offer.distance_km} km</p>
          )}

          {offer.booking_type && (
            <p>Type: {String(offer.booking_type).replaceAll("_", " ")}</p>
          )}

          {offer.scheduled_at && (
            <p>Scheduled: {formatDate(offer.scheduled_at)}</p>
          )}

          {offer.special_instructions && (
            <p>Instructions: {offer.special_instructions}</p>
          )}
        </div>

        <div style={{ textAlign: "right" }}>
          <strong>
            {Number.isFinite(Number(amount))
              ? formatCurrency(amount, currency)
              : "Earning unavailable"}
          </strong>

          <p
            style={{
              marginTop: "6px",
              fontWeight: 600,
              color: remaining <= 15 ? "#b42318" : "inherit",
            }}
          >
            {remaining > 0 ? `${remaining}s remaining` : "Expired"}
          </p>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "10px",
          marginTop: "14px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={() => onAccept?.(offer.offerId)}
          disabled={Boolean(actionLoading) || remaining <= 0}
        >
          {busy ? "Processing..." : "Accept booking"}
        </button>

        <button
          type="button"
          onClick={() => onReject?.(offer.offerId)}
          disabled={Boolean(actionLoading) || remaining <= 0}
        >
          Reject offer
        </button>
      </div>
    </article>
  );
}

// =======================
// PROVIDER OVERVIEW

export default function Overview() {
  const {
    bookingOffers = [],
    acceptBookingOffer,
    rejectBookingOffer,
    offerActionId,
    navigatePage,
  } = useOutletContext();

  const [dashboard, setDashboard] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Provider availability state.

  const [isOnline, setIsOnline] = useState(false);

  const [isAcceptingBookings, setIsAcceptingBookings] = useState(false);

  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const [availabilityError, setAvailabilityError] = useState("");

  // ======================================================
  // SYNC AVAILABILITY AFTER BOOKING ACCEPTANCE
  // ======================================================

  useEffect(() => {
    const handleAvailabilityUpdate = (event) => {
      const next = event.detail || {};

      if (typeof next.isOnline === "boolean") {
        setIsOnline(next.isOnline);
      }

      if (typeof next.isAcceptingBookings === "boolean") {
        setIsAcceptingBookings(next.isAcceptingBookings);
      }
    };

    window.addEventListener(
      "kaamdaar-provider-availability-updated",
      handleAvailabilityUpdate,
    );

    return () => {
      window.removeEventListener(
        "kaamdaar-provider-availability-updated",
        handleAvailabilityUpdate,
      );
    };
  }, []);

  // ======================================================
  // FETCH AUTHENTICATED PROVIDER DASHBOARD
  // ======================================================

  const fetchDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const accessToken = getAccessToken();

      if (!accessToken) {
        throw new Error("Access token not found. Please login again.");
      }

      const response = await apiRequest(PROVIDER_DASHBOARD_API, {
        method: "GET",

        headers: {
          Authorization: `Bearer ${accessToken}`,
        },

        signal,
      });

      if (!response?.data || typeof response.data !== "object") {
        throw new Error("Dashboard data was not received.");
      }

      setDashboard(response.data);

      // Restore availability from backend.
      // Do not automatically make the provider online.

      const backendAvailability = getAvailabilityState(
        response.data.availability || {},
      );

      setIsOnline(backendAvailability.isOnline);

      setIsAcceptingBookings(backendAvailability.isAcceptingBookings);
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("Provider dashboard API failed:", err);

        setError(err.message || "Unable to load provider dashboard.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetchDashboard(controller.signal);

    return () => controller.abort();
  }, [fetchDashboard]);

  // ======================================================
  // RETRY DASHBOARD API
  // ======================================================

  const handleRetry = () => {
    const controller = new AbortController();

    fetchDashboard(controller.signal);
  };

  // ======================================================
  // HANDLE GO ONLINE / GO OFFLINE
  // ======================================================

  const handleAvailabilityToggle = async () => {
    if (availabilityLoading) return;

    setAvailabilityLoading(true);
    setAvailabilityError("");

    try {
      let availabilityData;

      if (!isOnline) {
        // GO ONLINE:
        // 1. Get GPS location.
        // 2. Update location and H3 index.
        // 3. Activate availability.

        availabilityData = await goProviderOnline();
      } else {
        // GO OFFLINE.

        const accessToken = getAccessToken();

        if (!accessToken) {
          throw new Error("Authentication required. Please login again.");
        }

        const response = await apiRequest(API_ROUTES.provider.availability, {
          method: "PATCH",

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          body: {
            is_online: false,
          },
        });

        if (
          !response?.success ||
          response.code !== "AVAILABILITY_UPDATED" ||
          !response.data
        ) {
          throw new Error(
            response?.message || "Unable to update provider availability.",
          );
        }

        availabilityData = response.data;
      }

      // Always use the actual state returned by backend.

      const updatedAvailability = getAvailabilityState(availabilityData);

      setIsOnline(updatedAvailability.isOnline);

      setIsAcceptingBookings(updatedAvailability.isAcceptingBookings);

      // Keep dashboard availability in sync too.

      setDashboard((previousDashboard) => {
        if (!previousDashboard) return previousDashboard;

        return {
          ...previousDashboard,

          availability: {
            ...previousDashboard.availability,

            isOnline: updatedAvailability.isOnline,

            isAcceptingBookings: updatedAvailability.isAcceptingBookings,
          },
        };
      });
    } catch (err) {
      console.error("Provider availability update failed:", err);

      setAvailabilityError(
        err.message || "Unable to update your availability. Please try again.",
      );
    } finally {
      setAvailabilityLoading(false);
    }
  };

  // ======================================================
  // LOADING STATE
  // ======================================================

  if (loading && !dashboard) {
    return (
      <section className="kp-panel">
        <PanelHeader
          title="Dashboard Overview"
          subtitle="Loading your dashboard information..."
        />

        <div className="kp-profile-feedback">
          Please wait while we fetch your dashboard.
        </div>
      </section>
    );
  }

  // ======================================================
  // ERROR STATE
  // ======================================================

  if (error && !dashboard) {
    return (
      <section className="kp-panel">
        <PanelHeader
          title="Dashboard Overview"
          subtitle="Unable to load your dashboard."
        />

        <div className="kp-profile-error" role="alert">
          {error}
        </div>

        <button type="button" onClick={handleRetry} disabled={loading}>
          {loading ? "Retrying..." : "Retry"}
        </button>
      </section>
    );
  }

  // ======================================================
  // DASHBOARD DATA
  // ======================================================

  const provider = dashboard?.provider || {};

  const availability = dashboard?.availability || {};

  const today = dashboard?.today || {};

  const rating = dashboard?.rating || {};

  const wallet = dashboard?.wallet || {};

  const newRequests = Array.isArray(dashboard?.newRequests)
    ? dashboard.newRequests
    : [];

  const ongoingJobs = Array.isArray(dashboard?.ongoingJobs)
    ? dashboard.ongoingJobs
    : [];

  const currency = today.currency || wallet.currency || "INR";

  const serviceAreas = Array.isArray(provider.serviceAreas)
    ? provider.serviceAreas
        .map((area) => area.cityName)
        .filter(Boolean)
        .join(", ")
    : "";

  const providerName = provider.name || "Provider";

  const pendingBookingOffers = bookingOffers.filter(
    (offer) => offer.status === "PENDING",
  );

  // ======================================================
  // OVERVIEW UI
  // ======================================================

  return (
    <>
      {/* ==================================================
          PROVIDER AVAILABILITY TOGGLE
      ================================================== */}

      <section className="kp-panel kp-availability-panel">
        <div className="kp-availability-header">
          <div>
            <h3>Provider Availability</h3>

            <p>
              {isOnline
                ? isAcceptingBookings
                  ? "You are online and ready to receive new bookings."
                  : "You are online but not accepting new bookings currently."
                : "You are offline and not receiving new booking offers."}
            </p>
          </div>

          <button
            type="button"
            className={`kp-availability-toggle ${
              isOnline ? "online" : "offline"
            }`}
            onClick={handleAvailabilityToggle}
            disabled={availabilityLoading}
            aria-pressed={isOnline}
          >
            {availabilityLoading
              ? "Please wait..."
              : isOnline
                ? "Go Offline"
                : "Go Online"}
          </button>
        </div>

        {availabilityError && (
          <div className="kp-profile-error" role="alert">
            {availabilityError}
          </div>
        )}
      </section>

      {/* ==================================================
          LIVE BOOKING OFFERS
      ================================================== */}

      <section
        className="kp-panel"
        style={{
          marginBottom: "20px",
        }}
      >
        <PanelHeader
          title="Live booking offers"
          subtitle="Respond before the offer expires. The first provider to accept gets the booking."
          action="View all"
          onAction={() => navigatePage("bookings")}
        />

        {pendingBookingOffers.length > 0 ? (
          <div
            style={{
              display: "grid",
              gap: "14px",
            }}
          >
            {pendingBookingOffers.map((offer) => (
              <BookingOfferCard
                key={offer.offerId}
                offer={offer}
                onAccept={acceptBookingOffer}
                onReject={rejectBookingOffer}
                actionLoading={offerActionId}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No active booking offers"
            text="New offers will appear here as soon as matching finds an eligible booking for you."
          />
        )}
      </section>

      {/* ==================================================
          DASHBOARD STATISTICS
      ================================================== */}

      <section className="kp-stats-grid">
        <StatCard
          icon="₹"
          label="Today's earnings"
          value={formatCurrency(today.earnings, currency)}
          trend="Earnings generated today"
        />

        <StatCard
          icon="▣"
          label="Today's jobs"
          value={today.jobs ?? 0}
          trend="Jobs recorded today"
        />

        <StatCard
          icon="▤"
          label="Wallet balance"
          value={formatCurrency(wallet.availableBalance, currency)}
          trend={`Wallet: ${wallet.status || "ACTIVE"}`}
        />

        <StatCard
          icon="☆"
          label="Your rating"
          value={`${Number(rating.average || 0).toFixed(1)} / 5`}
          trend={`${rating.totalReviews ?? 0} customer reviews`}
        />
      </section>

      {/* ==================================================
          OVERVIEW GRID
      ================================================== */}

      <section className="kp-overview-grid">
        {/* ================================================
            NEW BOOKING REQUESTS
        ================================================ */}

        <div className="kp-panel">
          <PanelHeader
            title="New booking requests"
            action="View all"
            onAction={() => navigatePage("bookings")}
          />

          {newRequests.length ? (
            newRequests
              .slice(0, 5)
              .map((item, index) => (
                <ActivityCard key={item._id || item.id || index} item={item} />
              ))
          ) : (
            <EmptyState
              title="No new requests"
              text="New booking requests will appear here."
            />
          )}
        </div>

        {/* ================================================
            ONGOING JOBS
        ================================================ */}

        <div className="kp-panel">
          <PanelHeader
            title="Ongoing jobs"
            action="View all"
            onAction={() => navigatePage("bookings")}
          />

          {ongoingJobs.length ? (
            ongoingJobs
              .slice(0, 5)
              .map((item, index) => (
                <ActivityCard key={item._id || item.id || index} item={item} />
              ))
          ) : (
            <EmptyState
              title="No ongoing jobs"
              text="Your accepted and active jobs will appear here."
            />
          )}
        </div>

        {/* ================================================
            PROVIDER INFORMATION
        ================================================ */}

        <div className="kp-panel">
          <PanelHeader
            title="Provider profile"
            action="View profile"
            onAction={() => navigatePage("profile")}
          />

          <div className="kp-profile-summary">
            <div className="kp-profile-avatar">
              {provider.profileImage ? (
                <img
                  src={provider.profileImage}
                  alt={providerName}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    borderRadius: "50%",
                  }}
                />
              ) : (
                getInitials(providerName)
              )}
            </div>

            <div>
              <h3>{providerName}</h3>

              <p>
                {provider.providerType || "Provider"}{" "}
                <StatusBadge status={provider.approvalStatus} />
              </p>
            </div>
          </div>

          <div className="kp-profile-grid">
            <Info label="Mobile" value={display(provider.mobile)} />

            <Info
              label="Service area"
              value={display(serviceAreas, "Not added")}
            />

            <Info
              label="Provider type"
              value={display(provider.providerType)}
            />

            <Info label="Verification" value={display(provider.kycStatus)} />
          </div>
        </div>

        {/* ================================================
            AVAILABILITY AND WALLET
        ================================================ */}

        <div className="kp-panel">
          <PanelHeader title="Account overview" />

          <div className="kp-profile-grid">
            <Info
              label="Online status"
              value={isOnline ? "Online" : "Offline"}
            />

            <Info
              label="Booking availability"
              value={
                isAcceptingBookings
                  ? "Accepting bookings"
                  : "Not accepting bookings"
              }
            />

            <Info
              label="Pending wallet balance"
              value={formatCurrency(wallet.pendingBalance, currency)}
            />

            <Info
              label="Lifetime earnings"
              value={formatCurrency(wallet.lifetimeEarnings, currency)}
            />

            <Info
              label="Total withdrawn"
              value={formatCurrency(wallet.totalWithdrawn, currency)}
            />

            <Info label="Wallet status" value={display(wallet.status)} />
          </div>
        </div>
      </section>

      {/* ==================================================
          FOOTNOTE
      ================================================== */}

      <div className="kp-footnote">
        ⓘ &nbsp; Dashboard information is fetched from your registered provider
        account.
        {today.date && ` Dashboard date: ${formatDate(today.date)}`}
      </div>
    </>
  );
}
