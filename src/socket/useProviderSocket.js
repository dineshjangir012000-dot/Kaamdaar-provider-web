import { useEffect, useRef, useState } from "react";
import { connectSocket } from "./socket.js";

const useProviderSocket = ({
  enabled = false,
  onBookingOffer,
  onBookingOfferClosed,
} = {}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [socketError, setSocketError] = useState(null);

  const callbacksRef = useRef({
    onBookingOffer,
    onBookingOfferClosed,
  });

  useEffect(() => {
    callbacksRef.current = {
      onBookingOffer,
      onBookingOfferClosed,
    };
  }, [onBookingOffer, onBookingOfferClosed]);

  useEffect(() => {
    console.log("PROVIDER SOCKET EFFECT START:", { enabled });

    if (!enabled) {
      console.log("PROVIDER SOCKET DISABLED");

      setIsConnected(false);
      setSocketError(null);
      return;
    }

    let socket;

    try {
      socket = connectSocket();
    } catch (error) {
      console.error("SOCKET INITIALIZATION ERROR:", error);

      setSocketError(error.message);
      setIsConnected(false);
      return;
    }

    const handleConnect = () => {
      console.log("SOCKET CONNECTED:", {
        socketId: socket.id,
        connected: socket.connected,
      });

      setIsConnected(true);
      setSocketError(null);
    };

    const handleDisconnect = (reason) => {
      console.warn("SOCKET DISCONNECTED:", {
        reason,
        socketId: socket.id,
        connected: socket.connected,
        active: socket.active,
      });

      setIsConnected(false);
    };

    const handleConnectError = (error) => {
      console.error("SOCKET CONNECTION ERROR:", {
        message: error.message,
        data: error.data,
        active: socket.active,
        connected: socket.connected,
      });

      setIsConnected(false);
      setSocketError(error.message);
    };

    const handleBookingOffer = (offer) => {
      callbacksRef.current.onBookingOffer?.(offer);
    };

    const handleBookingOfferClosed = (offer) => {
      callbacksRef.current.onBookingOfferClosed?.(offer);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("booking_offer", handleBookingOffer);
    socket.on("booking_offer_closed", handleBookingOfferClosed);

    console.log("SOCKET STATE BEFORE CONNECT:", {
      connected: socket.connected,
      active: socket.active,
      id: socket.id,
    });

    if (socket.connected) {
      handleConnect();
    } else if (!socket.active) {
      console.log("SOCKET CONNECT ATTEMPT:", {
        connected: socket.connected,
        active: socket.active,
        id: socket.id,
      });

      socket.connect();
    } else {
      console.log("SOCKET RECONNECTION ALREADY ACTIVE");
    }

    return () => {
      console.log("PROVIDER SOCKET EFFECT CLEANUP: Removing listeners", {
        connected: socket.connected,
        active: socket.active,
        id: socket.id,
      });

      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("booking_offer", handleBookingOffer);
      socket.off("booking_offer_closed", handleBookingOfferClosed);

      // Do not disconnect the shared socket here.
      // React Strict Mode replays effects in development.
    };
  }, [enabled]);

  return {
    isConnected,
    socketError,
  };
};

export default useProviderSocket;
