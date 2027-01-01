const DEFAULT_API_BASE_URL = "http://192.168.1.33:4000/api/v1";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

export const REFRESH_TOKEN_URL = `${API_BASE_URL}/auth/token/refresh`;

export const API_ROUTES = {
  requestOtp: `${API_BASE_URL}/auth/otp/request`,
  verifyOtp: `${API_BASE_URL}/auth/otp/verify`,
  refreshToken: REFRESH_TOKEN_URL,

  logout: `${API_BASE_URL}/auth/logout`,
  logoutAll: `${API_BASE_URL}/auth/logout-all`,

  provider: {
    profile: `${API_BASE_URL}/provider/my-profile`,
    dashboard: `${API_BASE_URL}/provider/dashboard`,
    availability: `${API_BASE_URL}/provider/availability`,
    updateLocation: `${API_BASE_URL}/provider/updateProviderLocation`,

    bookingOffers: `${API_BASE_URL}/provider/booking-offers`,

    acceptBookingOffer: (offerId) =>
      `${API_BASE_URL}/provider/booking-offers/${offerId}/accept`,

    rejectBookingOffer: (offerId) =>
      `${API_BASE_URL}/provider/booking-offers/${offerId}/reject`,
  },
};

// ======================================================
// REFRESH REQUEST MANAGEMENT
// ======================================================

// Prevent multiple refresh requests at the same time.
let refreshPromise = null;

// ======================================================
// ACCESS TOKEN MANAGEMENT
// ======================================================

export const getAccessToken = () => {
  return localStorage.getItem("accessToken");
};

// ======================================================
// CLEAR LOCAL SESSION
// ======================================================

const clearSession = () => {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("isLoggedIn");
  localStorage.removeItem("userPhone");
  localStorage.removeItem("customer");
  localStorage.removeItem("providerUser");
  localStorage.removeItem("profileImage");

  // Notify application components about authentication changes.
  window.dispatchEvent(new Event("kaamdaar-auth-change"));
  window.dispatchEvent(new Event("kaamdaar-profile-image-change"));

  // Socket module listens for this event and disconnects.
  window.dispatchEvent(new Event("kaamdaar-auth-cleared"));

  // Redirect to login.
  if (
    window.location.pathname !== "/login" &&
    window.location.pathname !== "/otp"
  ) {
    window.location.assign("/login");
  }
};

// ======================================================
// REQUEST BODY HELPERS
// ======================================================

const isNativeRequestBody = (body) => {
  if (!body || typeof body !== "object") {
    return false;
  }

  return (
    (typeof FormData !== "undefined" && body instanceof FormData) ||
    (typeof Blob !== "undefined" && body instanceof Blob) ||
    (typeof URLSearchParams !== "undefined" &&
      body instanceof URLSearchParams) ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  );
};

// ======================================================
// REFRESH ACCESS TOKEN
// ======================================================

export async function refreshAccessToken() {
  // Reuse an existing refresh request if one is running.
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(REFRESH_TOKEN_URL, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          platform: "WEB",
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success !== true) {
        throw new Error(data.message || "Unable to refresh access token.");
      }

      const newAccessToken = data.data?.accessToken;

      if (!newAccessToken) {
        throw new Error("New access token was not received.");
      }

      // Save the newly generated access token.
      localStorage.setItem("accessToken", newAccessToken);

      // Notify Socket.IO that the access token has changed.
      // The socket module will handle reconnection.
      window.dispatchEvent(
        new CustomEvent("kaamdaar-access-token-updated", {
          detail: {
            accessToken: newAccessToken,
          },
        }),
      );

      return newAccessToken;
    } catch (error) {
      console.error("Access token refresh failed:", error);

      // Refresh failure means the current session cannot be continued.
      clearSession();

      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// ======================================================
// CENTRALIZED API REQUEST
// ======================================================

export async function apiRequest(url, options = {}, retry = true) {
  const { auth = true, headers: customHeaders = {}, ...fetchOptions } = options;

  const headers = new Headers(customHeaders);

  // ----------------------------------------------------
  // AUTOMATIC JSON BODY HANDLING
  // ----------------------------------------------------

  const requestBody = fetchOptions.body;

  if (
    requestBody !== undefined &&
    requestBody !== null &&
    typeof requestBody !== "string" &&
    !isNativeRequestBody(requestBody)
  ) {
    headers.set("Content-Type", "application/json");
    fetchOptions.body = JSON.stringify(requestBody);
  }

  // ----------------------------------------------------
  // ATTACH APPLICATION ACCESS TOKEN
  // ----------------------------------------------------

  if (auth) {
    const token = getAccessToken();

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  // ----------------------------------------------------
  // MAKE API REQUEST
  // ----------------------------------------------------

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
    credentials: "include",
  });

  // ----------------------------------------------------
  // HANDLE EXPIRED ACCESS TOKEN
  // ----------------------------------------------------

  if (response.status === 401 && auth && retry) {
    try {
      const newToken = await refreshAccessToken();

      // Retry original request using the refreshed token.
      const retryHeaders = new Headers(customHeaders);

      retryHeaders.set("Authorization", `Bearer ${newToken}`);

      return await apiRequest(
        url,
        {
          ...options,
          headers: retryHeaders,
        },
        false,
      );
    } catch (error) {
      throw new Error("Your session has expired. Please login again.");
    }
  }

  // ----------------------------------------------------
  // HANDLE API RESPONSE
  // ----------------------------------------------------

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    const error = new Error(
      data.message ||
        data.error?.message ||
        `API request failed (${response.status})`,
    );

    error.code = data.code;
    error.status = response.status;

    throw error;
  }

  return data;
}

// ======================================================
// AUTHENTICATION API HELPER
// ======================================================

// Use this helper for APIs authenticated using an
// external token, such as a Firebase ID token.
//
// Do not attach the application's access token or
// trigger its refresh mechanism for these requests.

export async function postAuthJson(url, body = {}, idToken = null) {
  return apiRequest(
    url,
    {
      method: "POST",
      body,
      auth: false,

      headers: idToken
        ? {
            Authorization: `Bearer ${idToken}`,
          }
        : {},
    },
    false,
  );
}

// ======================================================
// LOGOUT CURRENT SESSION
// ======================================================

export const logoutCurrentSession = async () => {
  return apiRequest(
    API_ROUTES.logout,
    {
      method: "POST",
    },
    false,
  );
};
