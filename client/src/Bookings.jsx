import { useEffect, useState } from "react";
import { api } from "./api.js";

export default function Bookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadBookings() {
    setError("");
    try {
      setBookings(await api("GET", "/bookings"));
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function handleCancel(id) {
    if (!window.confirm("Отменить бронь?")) return;
    try {
      await api("DELETE", "/bookings/" + id);
      loadBookings();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <h1>Мои брони</h1>
      {loading && <p>Загрузка...</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && bookings.length === 0 && <p>Броней пока нет</p>}
      {bookings.map((booking) => (
        <div className="box" key={booking.id}>
          <b>{booking.title}</b>
          <p>
            {booking.start_date} – {booking.end_date}
          </p>
          <button onClick={() => handleCancel(booking.id)}>Отменить</button>
        </div>
      ))}
    </>
  );
}
