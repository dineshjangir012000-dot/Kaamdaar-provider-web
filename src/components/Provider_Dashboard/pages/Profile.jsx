import { useEffect, useState } from "react";

import { PanelHeader, Info } from "../components/DashboardCommon";
import { API_BASE_URL, apiRequest } from "../../../api/api.js";

import { KycDocuments } from "../../KycDocuments/KycDocuments.jsx";
import "../../KycDocuments/KycDocuments.css";

const PROVIDER_ME_API = `${API_BASE_URL}/provider/my-profile`;

function readProviderUser() {
  try {
    return JSON.parse(localStorage.getItem("providerUser") || "{}");
  } catch {
    return {};
  }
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

function display(value, fallback = "Not available yet") {
  return value === undefined || value === null || value === ""
    ? fallback
    : value;
}

function serviceName(item) {
  if (typeof item === "string") return item;

  return item?.service_name || item?.subservice_name || item?.name || "";
}

function StatusPill({ children, tone = "neutral" }) {
  return <span className={`kp-status-pill ${tone}`}>{children}</span>;
}

export default function Profile() {
  const [user, setUser] = useState(readProviderUser);
  const [provider, setProvider] = useState(user.providerProfile || null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchProviderProfile() {
      setLoading(true);
      setError("");

      try {
        // Get access token saved after successful OTP login.
        const accessToken = localStorage.getItem("accessToken");

        if (!accessToken) {
          throw new Error(
            "Authentication token not found. Please login again.",
          );
        }

        // Fetch authenticated provider profile.
        const response = await apiRequest(PROVIDER_ME_API, {
          method: "GET",

          headers: {
            Authorization: `Bearer ${accessToken}`,
          },

          signal: controller.signal,
        });

        const providerData = response?.data;

        if (!providerData || typeof providerData !== "object") {
          throw new Error("Provider profile data was not received.");
        }

        setProvider(providerData);

        // Update cached provider information.
        const latestUser = readProviderUser();

        const updatedUser = {
          ...latestUser,
          providerProfile: providerData,
        };

        localStorage.setItem("providerUser", JSON.stringify(updatedUser));

        setUser(updatedUser);

        window.dispatchEvent(new Event("kaamdaar-provider-profile-updated"));
      } catch (err) {
        if (err.name !== "AbortError" && !controller.signal.aborted) {
          console.error("Get provider profile failed:", err);

          setError(err.message || "Unable to load provider profile.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchProviderProfile();

    return () => controller.abort();
  }, [retryCount]);

  // Use the latest API response first, then cached profile data.
  const profile = provider || user.providerProfile || {};

  const name =
    profile.display_name ||
    profile.business_name ||
    user.name ||
    user.fullName ||
    "Provider";

  const mobile = user.mobile || user.phone || user.mobileNumber;
  console.log("mobile", mobile.split("+91"));

  const email = user.email;

  const initials = getInitials(name);

  const services = Array.isArray(profile.service_ids)
    ? profile.service_ids
    : [];

  const subServices = Array.isArray(profile.sub_service_ids)
    ? profile.sub_service_ids
    : [];

  const serviceAreas = Array.isArray(profile.service_areas)
    ? profile.service_areas
    : [];

  console.log("serviceAreas ", serviceAreas);

  const approvalStatus = profile.approval?.status;
  const kycStatus = profile.kyc?.status;

  const bookingStatus = profile.is_accepting_bookings
    ? "Accepting bookings"
    : "Not accepting bookings";

  const onlineStatus = profile.is_online ? "Online" : "Offline";

  const rating = profile.rating || {};
  const performance = profile.performance || {};

  const kycDocuments = Array.isArray(profile.kyc?.documents)
    ? profile.kyc.documents
    : [];

  const formattedServiceAreas = serviceAreas
    .map((area) => {
      const city = area?.city_id?.city_name || "";

      const pincodes = Array.isArray(area?.pincode_ids)
        ? area.pincode_ids
            .map((pincode) => pincode?.postal_code)
            .filter(Boolean)
        : [];

      if (city && pincodes.length) {
        return `${city} (${pincodes.join(", ")})`;
      }

      return city || pincodes.join(", ");
    })
    .filter(Boolean);

  return (
    <section className="kp-panel kp-provider-profile-page">
      <PanelHeader
        title="Provider profile"
        subtitle="Your registered provider information."
      />

      {loading && !provider && (
        <div className="kp-profile-feedback">
          Loading your provider details...
        </div>
      )}

      {error && (
        <div className="kp-profile-error" role="alert">
          <p>{error}</p>

          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            disabled={loading}
          >
            {loading ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}

      <div className="kp-profile-summary large">
        <div className="kp-profile-avatar">{initials}</div>

        <div className="kp-profile-heading-details">
          <h2>{display(name, "Provider")}</h2>

          <p>
            {[mobile, profile.provider_type].filter(Boolean).join(" · ") ||
              "Provider account"}
          </p>

          <div className="kp-profile-statuses">
            <StatusPill
              tone={approvalStatus === "APPROVED" ? "success" : "warning"}
            >
              Approval: {display(approvalStatus, "Pending")}
            </StatusPill>

            <StatusPill tone={kycStatus === "APPROVED" ? "success" : "warning"}>
              KYC: {display(kycStatus, "Not available")}
            </StatusPill>
          </div>
        </div>
      </div>

      <h3 className="kp-profile-section-title">Personal Information</h3>

      <div className="kp-profile-grid detailed">
        <Info label="Display name" value={display(name)} />

        {/* <Info label="Business name" value={display(profile.business_name)} /> */}

        <Info
          label="Mobile number"
          value={display(`+91 ${mobile.replace("+91", "")}`)}
        />

        <Info label="Email address" value={display(email)} />

        {/* <Info label="Provider ID" value={display(profile._id)} /> */}

        <Info label="Provider type" value={display(profile.provider_type)} />

        <Info
          label="Experience"
          value={
            profile.experience_years !== undefined &&
            profile.experience_years !== null
              ? `${profile.experience_years} years`
              : "Not available yet"
          }
        />

        <Info label="Approval status" value={display(approvalStatus)} />

        <Info label="KYC status" value={display(kycStatus)} />

        <Info label="Online status" value={onlineStatus} />

        <Info label="Booking availability" value={bookingStatus} />

        <Info
          label="Service areas"
          value={
            formattedServiceAreas.length
              ? formattedServiceAreas.join(", ")
              : "Not added yet"
          }
        />
      </div>

      <div className="kp-profile-data-section">
        <div className="kp-kyc-section-heading">
          <div>
            <h3 className="kp-profile-section-title">KYC Documents</h3>

            <p>Documents submitted for provider verification.</p>
          </div>

          <StatusPill tone={kycStatus === "APPROVED" ? "success" : "warning"}>
            {display(kycStatus, "NOT SUBMITTED")}
          </StatusPill>
        </div>

        <KycDocuments documents={kycDocuments} />
      </div>

      <div className="kp-profile-data-section">
        <h3 className="kp-profile-section-title">Services Offered</h3>

        {services.length ? (
          <div className="kp-service-chip-list">
            {services.map((service, index) => (
              <span
                className="kp-service-chip"
                key={
                  service?._id ||
                  service?.slug ||
                  serviceName(service) ||
                  `service-${index}`
                }
              >
                {serviceName(service)}
              </span>
            ))}
          </div>
        ) : (
          <p className="kp-profile-empty-line">No services found.</p>
        )}
      </div>

      <div className="kp-profile-data-section">
        <h3 className="kp-profile-section-title">Sub-services</h3>

        {subServices.length ? (
          <div className="kp-service-chip-list">
            {subServices.map((service, index) => (
              <span
                className="kp-service-chip"
                key={
                  service?._id ||
                  service?.slug ||
                  serviceName(service) ||
                  `subservice-${index}`
                }
              >
                {serviceName(service)}
              </span>
            ))}
          </div>
        ) : (
          <p className="kp-profile-empty-line">No sub-services found.</p>
        )}
      </div>

      <div className="kp-profile-data-section">
        <h3 className="kp-profile-section-title">Performance</h3>

        <div className="kp-profile-grid detailed">
          <Info label="Average rating" value={display(rating.average, "0")} />

          <Info
            label="Total reviews"
            value={display(rating.total_reviews, "0")}
          />

          <Info
            label="Total bookings"
            value={display(performance.total_bookings, "0")}
          />

          <Info
            label="Completed bookings"
            value={display(performance.completed_bookings, "0")}
          />

          <Info
            label="Cancelled bookings"
            value={display(performance.cancelled_bookings, "0")}
          />

          <Info
            label="Active bookings"
            value={display(performance.active_bookings, "0")}
          />
        </div>
      </div>

      {profile.description && (
        <div className="kp-profile-data-section">
          <h3 className="kp-profile-section-title">About</h3>

          <p className="kp-profile-description">{profile.description}</p>
        </div>
      )}

      <p className="kp-readonly-note">
        Your provider information is fetched from your registered provider
        profile. Profile editing is not enabled here.
      </p>
    </section>
  );
}
