import { useOutletContext } from "react-router-dom";
import {
  PanelHeader,
  EmptyState,
  BookingMini,
} from "../components/DashboardCommon";
export default function MissedBookings() {
  const { missedBookings } = useOutletContext();
  return (
    <section className="kp-panel">
      <PanelHeader
        title="Cancelled by provider & missed"
        subtitle="Review expired and rejected booking requests."
      />
      <div className="kp-filter-controls">
        <select>
          <option>All dates</option>
          <option>Today</option>
          <option>Last 7 days</option>
          <option>Last 30 days</option>
        </select>
        <select>
          <option>All outcomes</option>
          <option>Expired</option>
          <option>Rejected</option>
        </select>
        <select>
          <option>All services</option>
          <option>Plumbing</option>
          <option>Cleaning</option>
        </select>
        <input placeholder="Search booking ID or service" />
      </div>
      {missedBookings.length ? (
        missedBookings.map((b) => <BookingMini key={b.id} booking={b} />)
      ) : (
        <EmptyState
          title="No missed bookings"
          text="Expired or rejected requests will be listed here."
        />
      )}
    </section>
  );
}
