import { useOutletContext } from "react-router-dom";
import { useState } from "react";
import { PanelHeader, EmptyState, BookingCard } from "../components/DashboardCommon";
import "./Bookings.css";

export default function Bookings() {
  const { bookings = [], respondToBooking } = useOutletContext();
  const [activeTab, setActiveTab] = useState("requests");
  const [filter, setFilter] = useState("All");

  const visibleRequests = bookings.filter((booking) => {
    if (filter === "All") return true;
    return ["New", "NEW", "New request"].includes(booking.status);
  });

  const tabs = [
    { id: "requests", label: "Booking Requests" },
    { id: "ongoing", label: "Ongoing Jobs" },
    { id: "completed", label: "Completed Jobs" },
  ];

  return (
    <section className="kp-panel kp-bookings-page">
      <PanelHeader
        title="Bookings"
        subtitle="Manage incoming requests, ongoing work and completed jobs."
      />

      <div className="kp-booking-main-tabs" role="tablist" aria-label="Booking sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`kp-booking-main-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "requests" && (
        <div className="kp-booking-section">
          <PanelHeader
            title="Booking requests"
            subtitle="Review incoming requests and respond before the timer expires."
          />
          <div className="kp-filter-row">
            <div className="kp-tabs">
              <button type="button" className={filter === "All" ? "selected" : ""} onClick={() => setFilter("All")}>
                All requests
              </button>
              <button type="button" className={filter === "New" ? "selected" : ""} onClick={() => setFilter("New")}>
                New ({bookings.filter((b) => ["New", "NEW", "New request"].includes(b.status)).length})
              </button>
            </div>
            <span className="kp-muted">{bookings.length} active request(s)</span>
          </div>

          {visibleRequests.length > 0 ? (
            <div className="kp-booking-list">
              {visibleRequests.map((booking) => (
                <BookingCard key={booking.id} booking={booking} onRespond={respondToBooking} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No booking requests right now"
              text="When the dispatch system sends a request to you, it will appear here."
            />
          )}
        </div>
      )}

      {activeTab === "ongoing" && (
        <div className="kp-booking-section">
          <PanelHeader title="Ongoing jobs" subtitle="Track and manage your currently active service bookings." />
          <div className="kp-booking-content">
            <EmptyState title="No ongoing jobs right now" text="Bookings currently in progress will appear here." />
          </div>
        </div>
      )}

      {activeTab === "completed" && (
        <div className="kp-booking-section">
          <PanelHeader title="Completed jobs" subtitle="View your successfully completed service bookings." />
          <div className="kp-booking-content">
            <EmptyState title="No completed jobs yet" text="Your completed service bookings will appear here." />
          </div>
        </div>
      )}
    </section>
  );
}
