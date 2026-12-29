import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import "./Otp.css";
import Logo from "../../assets/Kaamdaar_Primary_Logo_400x137.png";

import { API_BASE_URL, apiRequest } from "../../api/api";

// ======================================================
// CONFIGURATION
// ======================================================

const OTP_LENGTH = 6;
const RESEND_SECONDS = 44;

const VERIFY_OTP_API = `${API_BASE_URL}/auth/otp/verify`;

const REQUEST_OTP_API = `${API_BASE_URL}/auth/otp/request`;

// ======================================================
// OTP COMPONENT
// ======================================================

const OTP = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const inputRefs = useRef([]);

  // ====================================================
  // MOBILE NUMBER AND OTP SESSION
  // ====================================================

  const fullMobile =
    location.state?.fullMobile || sessionStorage.getItem("userPhone") || "";

  const normalizedMobile =
    typeof fullMobile === "string" ? fullMobile.replace(/\s/g, "") : "";

  const sessionInfo =
    location.state?.sessionInfo ||
    sessionStorage.getItem("otpSessionInfo") ||
    "";

  // Separate country code and mobile number.
  const parsedPhone = normalizedMobile.match(/^(\+\d{1,3})(\d{10})$/);

  const draft =
    location.state?.draft ||
    (parsedPhone
      ? {
          country_code: parsedPhone[1],
          mobile: parsedPhone[2],
        }
      : null);

  // ====================================================
  // STATES
  // ====================================================

  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [seconds, setSeconds] = useState(RESEND_SECONDS);

  // ====================================================
  // COUNTDOWN TIMER
  // ====================================================

  useEffect(() => {
    if (seconds <= 0) return;

    const timer = setTimeout(() => {
      setSeconds((current) => current - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [seconds]);

  // ====================================================
  // INITIAL INPUT FOCUS
  // ====================================================

  useEffect(() => {
    if (draft?.mobile) {
      inputRefs.current[0]?.focus();
    }
  }, [draft?.mobile]);

  // ====================================================
  // VALIDATE LOGIN SESSION
  // ====================================================

  useEffect(() => {
    if (!draft?.mobile || !draft?.country_code) {
      setError("Mobile number not found. Please return to login.");

      return;
    }

    if (!sessionInfo) {
      setError("OTP session not found. Please login again.");
    }
  }, [draft?.mobile, draft?.country_code, sessionInfo]);

  // ====================================================
  // HANDLE OTP INPUT
  // ====================================================

  const handleChange = (index, value) => {
    const digit = value.replace(/\D/g, "").slice(-1);

    setOtp((current) => {
      const next = [...current];

      next[index] = digit;

      return next;
    });

    setError("");
    setMessage("");

    if (digit && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // ====================================================
  // HANDLE KEYBOARD NAVIGATION
  // ====================================================

  const handleKeyDown = (index, event) => {
    if (event.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // ====================================================
  // HANDLE OTP PASTE
  // ====================================================

  const handlePaste = (event) => {
    event.preventDefault();

    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!pastedDigits) return;

    setOtp(
      Array.from(
        { length: OTP_LENGTH },
        (_, index) => pastedDigits[index] || "",
      ),
    );

    setError("");
    setMessage("");

    const nextIndex = Math.min(pastedDigits.length, OTP_LENGTH - 1);

    inputRefs.current[nextIndex]?.focus();
  };

  // ====================================================
  // VERIFY OTP
  // ====================================================

  const handleVerify = async (event) => {
    event.preventDefault();

    if (loading || resending) return;

    setError("");
    setMessage("");

    // Validate mobile number.
    if (!draft?.mobile || !draft?.country_code) {
      setError("Mobile number not found. Please login again.");
      return;
    }

    // Get the latest OTP session.
    const currentSessionInfo =
      sessionStorage.getItem("otpSessionInfo") || sessionInfo;

    if (!currentSessionInfo) {
      setError("OTP session expired. Please login again.");
      return;
    }

    // Validate OTP.
    const otpValue = otp.join("");

    if (otpValue.length !== OTP_LENGTH) {
      setError("Please enter the complete 6-digit OTP.");
      return;
    }

    try {
      setLoading(true);

      const phone = `${draft.country_code}${draft.mobile}`;

      // Verify OTP API.
      const response = await apiRequest(
        VERIFY_OTP_API,
        {
          method: "POST",
          auth: false,
          body: {
            phone,
            sessionInfo: currentSessionInfo,
            code: otpValue,
            platform: "WEB",
          },
        },
        false,
      );

      console.log("OTP Verification Response:", response);

      const data = response?.data;

      // Validate API response.
      if (response?.status !== true || !data?.accessToken || !data?.user?.id) {
        throw new Error(response?.message || "OTP verification failed.");
      }

      const loggedInUser = data.user;

      // Validate provider role.
      const userRole = loggedInUser.user_type;

      if (userRole !== "PROVIDER") {
        throw new Error(
          "This account is not authorized to access the provider application.",
        );
      }

      // Validate account status.
      if (loggedInUser.account_status !== "ACTIVE") {
        throw new Error("Your account is not active. Please contact support.");
      }

      // Validate mobile verification.
      if (!loggedInUser.mobile_verified) {
        throw new Error("Mobile number is not verified.");
      }

      // Validate provider profile.
      if (!data.providerProfile?.id) {
        throw new Error("Provider profile not found. Please contact support.");
      }

      // Prepare provider account information.
      const accountData = {
        id: loggedInUser.id,
        name: loggedInUser.name || "",
        mobile: loggedInUser.mobile || phone,
        email: loggedInUser.email || "",
        role: userRole,
        user_type: userRole,
        profile_image: loggedInUser.profile_image || null,
        profile_completed: loggedInUser.profile_completed ?? false,
        mobile_verified: loggedInUser.mobile_verified,
        providerProfile: data.providerProfile,
      };

      // Save authentication information.
      localStorage.setItem("accessToken", data.accessToken);
      localStorage.setItem("isLoggedIn", "true");
      localStorage.setItem("userPhone", accountData.mobile);
      localStorage.setItem("providerUser", JSON.stringify(accountData));

      if (data.session?.sessionId) {
        sessionStorage.setItem("providerSessionId", data.session.sessionId);
      }

      // Notify authentication listeners.
      window.dispatchEvent(new Event("kaamdaar-auth-change"));

      // Navigate to provider application.
      navigate("/dashboard/profile");
    } catch (err) {
      console.error("OTP verification failed:", err);

      setError(err.message || "Unable to verify OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ====================================================
  // RESEND OTP
  // ====================================================

  const handleResend = async () => {
    if (seconds > 0 || resending || loading) {
      return;
    }

    if (!draft?.mobile || !draft?.country_code) {
      setError("Mobile number not found. Please login again.");

      return;
    }

    try {
      setError("");
      setMessage("");

      setResending(true);

      const phone = `${draft.country_code}${draft.mobile}`;

      // ------------------------------------------------
      // REQUEST NEW OTP
      // ------------------------------------------------

      const result = await apiRequest(
        REQUEST_OTP_API,
        {
          method: "POST",
          auth: false,

          body: {
            phone,
          },
        },
        false,
      );

      // ------------------------------------------------
      // VALIDATE RESPONSE
      // ------------------------------------------------

      if (result.status !== true && result.success !== true) {
        throw new Error(result.message || "Unable to resend OTP.");
      }

      // ------------------------------------------------
      // GET NEW SESSION INFO
      // ------------------------------------------------

      const newSessionInfo = result.data?.sessionInfo || result.sessionInfo;

      if (!newSessionInfo) {
        throw new Error("New sessionInfo was not received from backend.");
      }

      // Store updated OTP session.
      sessionStorage.setItem("otpSessionInfo", newSessionInfo);

      // Reset OTP inputs and countdown.
      setOtp(Array(OTP_LENGTH).fill(""));

      setSeconds(RESEND_SECONDS);

      setMessage("A new OTP has been sent.");

      inputRefs.current[0]?.focus();
    } catch (err) {
      console.error("Resend OTP failed:", err);

      setError(err.message || "Unable to resend OTP. Please try again.");
    } finally {
      setResending(false);
    }
  };

  // ====================================================
  // DISPLAY HELPERS
  // ====================================================

  const maskedMobile = draft?.mobile
    ? `${draft.country_code} ${draft.mobile.replace(
        /^(\d{2})\d+(\d{2})$/,
        "$1••••••$2",
      )}`
    : "Unknown number";

  const formattedTime = `00:${String(seconds).padStart(2, "0")}`;

  const hasSessionInfo = Boolean(
    sessionStorage.getItem("otpSessionInfo") || sessionInfo,
  );

  // ====================================================
  // UI
  // ====================================================

  return (
    <div className="auth-wrapper">
      <div className="otp-card">
        <div className="otp-blue-header">
          <div className="logo-box">
            <img src={Logo} alt="Kaamdaar Logo" className="otp-logo" />
          </div>
        </div>

        <div className="otp-body">
          <h2>Verify OTP</h2>

          <p className="otp-subtext">
            We have sent a 6-digit OTP to
            <br />
            <strong>{maskedMobile}</strong>
          </p>

          <form onSubmit={handleVerify}>
            {/* OTP INPUTS */}

            <div className="otp-inputs">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(element) => {
                    inputRefs.current[index] = element;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  aria-label={`OTP digit ${index + 1}`}
                  maxLength={1}
                  value={digit}
                  onChange={(event) => handleChange(index, event.target.value)}
                  onKeyDown={(event) => handleKeyDown(index, event)}
                  onPaste={handlePaste}
                  onFocus={(event) => event.target.select()}
                  disabled={loading || !draft?.mobile}
                  required
                />
              ))}
            </div>

            {/* ERROR MESSAGE */}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            {/* SUCCESS MESSAGE */}

            {message && (
              <p className="auth-input-help" role="status">
                {message}
              </p>
            )}

            {/* RESEND OTP */}

            <p className="resend-text">
              {seconds > 0 ? (
                <>
                  Resend OTP in <strong>{formattedTime}</strong>
                </>
              ) : (
                <>
                  Didn't receive the OTP?{" "}
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={resending || loading}
                  >
                    {resending ? "Resending..." : "Resend OTP"}
                  </button>
                </>
              )}
            </p>

            <div id="recaptcha-container"></div>

            {/* CONTINUE BUTTON */}

            <div className="otp-footer">
              <button
                type="submit"
                className="auth-btn"
                disabled={
                  loading || resending || !draft?.mobile || !hasSessionInfo
                }
              >
                {loading ? "Verifying..." : "Continue"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default OTP;
