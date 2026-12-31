import { useCallback, useEffect, useRef, useState } from "react";
import { socket, connectSocket, disconnectSocket } from "./socket.js";

const useProviderSocket = ({
  enabled = true,
  onBookingOffer,
  onBookingOfferClosed,
  onBookingOfferAccepted,
} = {}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [socketError, setSocketError] = useState(null);

  // Keep the latest callbacks without repeatedly registering socket listeners.
  const callbacksRef = useRef({
    onBookingOffer,
    onBookingOfferClosed,
    onBookingOfferAccepted,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBookingOffer,
      onBookingOfferClosed,
      onBookingOfferAccepted,
    };
  }, [onBookingOffer, onBookingOfferClosed, onBookingOfferAccepted]);

  // Socket connected successfully.
  const handleConnect = useCallback(() => {
    console.log("[PROVIDER SOCKET] CONNECTED", {
      socketId: socket.id,
      connected: socket.connected,
    });

    setIsConnected(true);
    setSocketError(null);
  }, []);

  // Backend confirms that the provider joined their room.
  const handleProviderConnected = useCallback((payload) => {
    console.log("[PROVIDER SOCKET] PROVIDER ROOM CONFIRMED:", payload);

    if (payload?.success) {
      setIsReady(true);
    }
  }, []);

  // Backend sends a new booking offer.
  const handleBookingOffer = useCallback((payload) => {
    console.log("[PROVIDER SOCKET] BOOKING OFFER RECEIVED:", {
      payload,
      socketId: socket.id,
      connected: socket.connected,
    });

    callbacksRef.current.onBookingOffer?.(payload);
  }, []);

  // Backend closes a booking offer.
  const handleBookingOfferClosed = useCallback((payload) => {
    console.log("[PROVIDER SOCKET] BOOKING OFFER CLOSED:", payload);

    callbacksRef.current.onBookingOfferClosed?.(payload);
  }, []);

  // Another provider has accepted the booking.
  const handleBookingOfferAccepted = useCallback((payload) => {
    console.log("[PROVIDER SOCKET] BOOKING OFFER ACCEPTED:", payload);

    callbacksRef.current.onBookingOfferAccepted?.(payload);
  }, []);

  // Connection error.
  const handleConnectError = useCallback((error) => {
    console.error("[PROVIDER SOCKET] CONNECTION ERROR:", error);

    setSocketError(error?.message || "Socket connection failed.");
    setIsConnected(false);
    setIsReady(false);
  }, []);

  // Socket disconnected.
  const handleDisconnect = useCallback((reason) => {
    console.warn("[PROVIDER SOCKET] DISCONNECTED:", reason);

    setIsConnected(false);
    setIsReady(false);
  }, []);

  // TEMPORARY DIAGNOSTIC:
  // This logs every event received by the provider browser.
  const handleAnyEvent = useCallback((eventName, ...args) => {
    console.log("[PROVIDER SOCKET] EVENT RECEIVED:", {
      eventName,
      payload: args,
      socketId: socket.id,
      connected: socket.connected,
    });
  }, []);

  useEffect(() => {
    if (!enabled) {
      setIsConnected(false);
      setIsReady(false);
      setSocketError(null);
      disconnectSocket();
      return;
    }

    console.log("[PROVIDER SOCKET] INITIALIZING...");

    // Register listeners before connecting so we don't miss early events.
    socket.on("connect", handleConnect);
    socket.on("provider:connected", handleProviderConnected);
    socket.on("connect_error", handleConnectError);
    socket.on("disconnect", handleDisconnect);

    socket.on("booking_offer", handleBookingOffer);
    socket.on("booking_offer_closed", handleBookingOfferClosed);
    socket.on("booking_offer_accepted", handleBookingOfferAccepted);

    // Diagnostic listener for every incoming event.
    socket.onAny(handleAnyEvent);

    if (socket.connected) {
      handleConnect();
    } else {
      connectSocket();
    }

    return () => {
      console.log("[PROVIDER SOCKET] CLEANING UP LISTENERS...");

      socket.off("connect", handleConnect);
      socket.off("provider:connected", handleProviderConnected);
      socket.off("connect_error", handleConnectError);
      socket.off("disconnect", handleDisconnect);

      socket.off("booking_offer", handleBookingOffer);
      socket.off("booking_offer_closed", handleBookingOfferClosed);
      socket.off("booking_offer_accepted", handleBookingOfferAccepted);

      socket.offAny(handleAnyEvent);

      disconnectSocket();
    };
  }, [
    enabled,
    handleConnect,
    handleProviderConnected,
    handleConnectError,
    handleDisconnect,
    handleBookingOffer,
    handleBookingOfferClosed,
    handleBookingOfferAccepted,
    handleAnyEvent,
  ]);

  return {
    isConnected,
    isReady,
    socketError,
  };
};

export default useProviderSocket;
