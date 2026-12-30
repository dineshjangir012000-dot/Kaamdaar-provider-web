import { io } from "socket.io-client";
import { getAccessToken } from "../api/api.js";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://192.168.1.33:4000";

let socket = null;

export const connectSocket = () => {
  const accessToken = getAccessToken();

  if (!accessToken) {
    throw new Error("Access token is missing. Cannot connect socket.");
  }

  if (socket) {
    socket.auth = { accessToken };
    return socket;
  }

  socket = io(SOCKET_URL, {
    autoConnect: false,
    transports: ["websocket"],
    auth: { accessToken },
    withCredentials: true,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 10000,
  });

  console.log("SOCKET INSTANCE CREATED:", SOCKET_URL);

  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (!socket) return;

  console.log("MANUALLY DISCONNECTING SOCKET");

  socket.disconnect();
  socket.removeAllListeners();
  socket = null;
};

export const updateSocketAuth = (accessToken) => {
  if (!accessToken || !socket) return;

  console.log("SOCKET ACCESS TOKEN UPDATED");

  socket.auth = { accessToken };

  // Reconnect only if an established connection needs new credentials.
  if (socket.connected) {
    socket.disconnect();
    socket.connect();
  }
};

window.addEventListener("kaamdaar-access-token-updated", (event) => {
  const accessToken = event.detail?.accessToken;

  if (accessToken) {
    updateSocketAuth(accessToken);
  }
});

window.addEventListener("kaamdaar-auth-cleared", () => {
  disconnectSocket();
});
