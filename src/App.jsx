import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import Login from "./components/Login/Login.jsx";
import OTP from "./components/OTP/Otp.jsx";
import ProviderDashboard from "./components/Provider_Dashboard/ProviderDashboard.jsx";
import Overview from "./components/Provider_Dashboard/pages/Overview.jsx";
import Bookings from "./components/Provider_Dashboard/pages/Bookings.jsx";
import MissedBookings from "./components/Provider_Dashboard/pages/MissedBookings.jsx";
import Wallet from "./components/Provider_Dashboard/pages/Wallet.jsx";
import Reviews from "./components/Provider_Dashboard/pages/Reviews.jsx";
import Profile from "./components/Provider_Dashboard/pages/Profile.jsx";

function getSavedProvider() {
  try {
    const user = JSON.parse(localStorage.getItem("providerUser") || "null");
    return user && user.id ? user : null;
  } catch {
    return null;
  }
}

function RegisteredUserRoute() {
  return getSavedProvider() ? <Outlet /> : <Navigate to="/login" replace />;
}

function FirstTimeUserRoute() {
  return getSavedProvider() ? <Navigate to="/dashboard/profile" replace /> : <Outlet />;
}

function HomeRedirect() {
  return <Navigate to={getSavedProvider() ? "/dashboard/profile" : "/login"} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route element={<FirstTimeUserRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/otp" element={<OTP />} />
        </Route>
        <Route element={<RegisteredUserRoute />}>
          <Route path="/dashboard" element={<ProviderDashboard />}>
            <Route index element={<Navigate to="profile" replace />} />
            <Route path="overview" element={<Overview />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="missed" element={<MissedBookings />} />
            <Route path="wallet" element={<Wallet />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="profile" element={<Profile />} />
          </Route>
        </Route>
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
