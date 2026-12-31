import { io } from "socket.io-client";
import { getAccessToken } from "../api/api.js";

// ======================================================
// SOCKET CONFIGURATION
// ======================================================

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;

if (!SOCKET_URL) {
  console.error("VITE_SOCKET_URL is not configured.");
}

// ======================================================
// SOCKET INSTANCE
// ======================================================

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  withCredentials: true,

  // Fetch the latest token whenever Socket.IO connects
  // or attempts to reconnect.
  auth: (callback) => {
    const accessToken = getAccessToken();

    callback({
      accessToken,
    });
  },
});

// ======================================================
// CONNECT SOCKET
// ======================================================

export const connectSocket = () => {
  const accessToken = getAccessToken();

  if (!accessToken) {
    console.warn("Socket connection skipped: Access token missing.");
    return;
  }

  if (!SOCKET_URL) {
    console.error("Socket connection skipped: Socket URL missing.");
    return;
  }

  // Avoid duplicate connection attempts.
  if (socket.connected || socket.active) {
    return;
  }

  socket.connect();
};

// ======================================================
// DISCONNECT SOCKET
// ======================================================

export const disconnectSocket = () => {
  if (socket.connected || socket.active) {
    socket.disconnect();
  }
};

// ======================================================
// ACCESS TOKEN UPDATED
// ======================================================

// When the API refreshes the access token,
// reconnect so the backend authenticates the new token.

const handleAccessTokenUpdated = (event) => {
  const newAccessToken = event.detail?.accessToken;

  if (!newAccessToken) {
    console.warn("Socket reconnection skipped: Updated token missing.");
    return;
  }

  // Only reconnect if the socket is already in use.
  if (!socket.connected && !socket.active) {
    return;
  }

  socket.disconnect();
  socket.connect();
};

// ======================================================
// AUTHENTICATION CLEARED
// ======================================================

// Disconnect when the API clears the local session.

const handleAuthenticationCleared = () => {
  disconnectSocket();
};

// ======================================================
// GLOBAL SOCKET AUTH EVENTS
// ======================================================

if (typeof window !== "undefined") {
  window.addEventListener(
    "kaamdaar-access-token-updated",
    handleAccessTokenUpdated,
  );

  window.addEventListener("kaamdaar-auth-cleared", handleAuthenticationCleared);
}
