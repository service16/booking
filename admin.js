import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabase = createClient(window.SKYVERO.supabaseUrl, window.SKYVERO.anonKey);
const endpoint = `${window.SKYVERO.supabaseUrl}/functions/v1/skyvero-api`;
const message = document.querySelector("#admin-message");
const list = document.querySelector("#bookings");
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout");

const statuses = [
  "request_received", "quote_sent", "reservation_pending", "confirmed",
  "ticketed", "checked_in", "boarding", "in_flight", "landed", "delayed", "cancelled"
];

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

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

async function loadBookings() {
  const { bookings } = await api("admin-list");
  list.innerHTML = bookings.map(b => `
    <article class="booking-row">
      <h3>${escapeHtml(b.tracking_reference)} · ${escapeHtml(b.passenger_first_name)} ${escapeHtml(b.passenger_last_name)}</h3>
      <p>${escapeHtml(b.origin)} → ${escapeHtml(b.destination)} · ${escapeHtml(b.departure_date)}</p>
      <p>${escapeHtml(b.email)}${b.phone ? ` · ${escapeHtml(b.phone)}` : ""}</p>
      <p>Request notes: ${escapeHtml(b.notes || "None")}</p>
      <form class="update-form" data-id="${escapeHtml(b.id)}">
        <div class="admin-fields">
          <label>Status<select name="status">${statuses.map(s =>
            `<option value="${s}" ${s === b.status ? "selected" : ""}>${s.replaceAll("_", " ")}</option>`
          ).join("")}</select></label>
          <label>Quote amount (USD)<input name="quoteAmount" type="number" min="0" step="0.01" value="${b.quote_amount ?? ""}"></label>
          <label>Payment status<select name="paymentStatus">
            ${["unpaid", "paid", "refunded"].map(s =>
              `<option value="${s}" ${s === b.payment_status ? "selected" : ""}>${s}</option>`
            ).join("")}
          </select></label>
          <label>Verified payment reference<input name="paymentReference" value="${escapeHtml(b.payment_reference || "")}"></label>
          <label>Actual supplier reference<input name="supplierReference" value="${escapeHtml(b.supplier_reference || "")}"></label>
          <label>Actual ticket number<input name="ticketNumber" value="${escapeHtml(b.ticket_number || "")}"></label>
          <label>Actual flight number<input name="flightNumber" value="${escapeHtml(b.flight_number || "")}"></label>
        </div>
        <p><button class="button" type="submit">Save changes</button></p>
      </form>
    </article>
  `).join("") || "<p>No requests yet.</p>";
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  message.textContent = "Signing in…";
  try {
    const values = Object.fromEntries(new FormData(loginForm));
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) throw error;
    loginForm.hidden = true;
    logoutButton.hidden = false;
    await loadBookings();
    message.textContent = "Signed in.";
  } catch (error) {
    message.textContent = error.message;
  }
});

logoutButton.addEventListener("click", async () => {
  await supabase.auth.signOut();
  list.innerHTML = "";
  loginForm.hidden = false;
  logoutButton.hidden = true;
  message.textContent = "Signed out.";
});

list.addEventListener("submit", async event => {
  if (!event.target.matches(".update-form")) return;
  event.preventDefault();
  try {
    const values = Object.fromEntries(new FormData(event.target));
    await api("admin-update", { id: event.target.dataset.id, ...values });
    message.textContent = "Booking updated.";
    await loadBookings();
  } catch (error) {
    message.textContent = error.message;
  }
});
