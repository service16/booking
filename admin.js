import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(window.SKYVERO.supabaseUrl, window.SKYVERO.anonKey);
const endpoint = `${window.SKYVERO.supabaseUrl}/functions/v1/skyvero-api`;
const loginForm = document.querySelector("#login-form");
const dashboard = document.querySelector("#dashboard");
const message = document.querySelector("#admin-message");
const list = document.querySelector("#booking-list");

const statuses = [
  "request_received", "quote_sent", "reservation_pending", "confirmed",
  "ticketed", "checked_in", "boarding", "in_flight", "landed", "delayed", "cancelled"
];
const statusNames = {
  request_received: "Request received", quote_sent: "Quote sent",
  reservation_pending: "Reservation pending", confirmed: "Booking confirmed",
  ticketed: "Ticketed", checked_in: "Checked in", boarding: "Boarding",
  in_flight: "In flight", landed: "Landed", delayed: "Delayed", cancelled: "Cancelled"
};

async function api(action, values = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify({ action, ...values })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

async function loadBookings() {
  const { bookings } = await api("admin-list");
  if (!bookings.length) {
    list.innerHTML = '<article class="admin-booking"><p>No quote requests yet.</p></article>';
    return;
  }

  list.innerHTML = bookings.map(b => `
    <article class="admin-booking">
      <h2>${safe(b.passenger_first_name)} ${safe(b.passenger_last_name)}
        <span class="status-pill">${safe(statusNames[b.status] || b.status)}</span>
      </h2>
      <p class="booking-meta">${safe(b.tracking_reference)} · ${safe(b.origin)} → ${safe(b.destination)} · ${safe(b.departure_date)}</p>
      <p class="booking-meta">${safe(b.email)}${b.phone ? ` · ${safe(b.phone)}` : ""}</p>
      <p class="booking-meta">Customer notes: ${safe(b.notes || "None")}</p>
      <form class="update-form" data-id="${safe(b.id)}">
        <div class="admin-fields">
          <label>Booking status
            <select name="status">${statuses.map(s =>
              `<option value="${s}" ${s === b.status ? "selected" : ""}>${safe(statusNames[s])}</option>`
            ).join("")}</select>
          </label>
          <label>Quote amount
            <input name="quoteAmount" type="number" min="0" step="0.01" value="${safe(b.quote_amount ?? "")}">
          </label>
          <label>Payment status
            <select name="paymentStatus">${["unpaid", "paid", "refunded"].map(s =>
              `<option value="${s}" ${s === b.payment_status ? "selected" : ""}>${s}</option>`
            ).join("")}</select>
          </label>
          <label>Verified payment reference
            <input name="paymentReference" value="${safe(b.payment_reference || "")}">
          </label>
          <label>Supplier booking reference
            <input name="supplierReference" value="${safe(b.supplier_reference || "")}">
          </label>
          <label>Ticket number
            <input name="ticketNumber" value="${safe(b.ticket_number || "")}">
          </label>
          <label>Flight number
            <input name="flightNumber" value="${safe(b.flight_number || "")}">
          </label>
          <button class="button button-primary" type="submit">Save updates</button>
        </div>
      </form>
    </article>
  `).join("");
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  message.textContent = "Signing in…";
  try {
    const { email, password } = Object.fromEntries(new FormData(loginForm));
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    loginForm.hidden = true;
    dashboard.hidden = false;
    await loadBookings();
    message.textContent = "Signed in.";
  } catch (error) {
    message.textContent = error.message;
  }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  await supabase.auth.signOut();
  dashboard.hidden = true;
  loginForm.hidden = false;
  list.replaceChildren();
  message.textContent = "Signed out.";
});

document.querySelector("#refresh-button").addEventListener("click", async () => {
  try {
    await loadBookings();
    message.textContent = "Requests refreshed.";
  } catch (error) {
    message.textContent = error.message;
  }
});

list.addEventListener("submit", async event => {
  if (!event.target.matches(".update-form")) return;
  event.preventDefault();
  message.textContent = "Saving…";
  try {
    const values = Object.fromEntries(new FormData(event.target));
    await api("admin-update", { id: event.target.dataset.id, ...values });
    await loadBookings();
    message.textContent = "Booking updated.";
  } catch (error) {
    message.textContent = error.message;
  }
});
