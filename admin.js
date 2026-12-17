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

let currentBookings = [];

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
    "&": "&", "<": "<", ">": ">", '"': """, "'": "'"
  })[char]);
}

function generateReference() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let ref = "SV-";
  for (let i = 0; i < 10; i++) {
    ref += chars[Math.floor(Math.random() * chars.length)];
  }
  return ref;
}

// Injects the "Book New Flight" form into #dashboard automatically
function injectNewBookingForm() {
  if (document.querySelector("#new-booking-card")) return;

  const wrapper = document.createElement("article");
  wrapper.id = "new-booking-card";
  wrapper.className = "admin-booking";
  wrapper.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;">
      <h2 style="margin:0;">+ Book a New Flight</h2>
      <button type="button" class="button" id="toggle-new-booking">Hide / Show Form</button>
    </div>
    <form id="new-booking-form" style="margin-top:1rem;">
      <div class="admin-fields">
        <label>First name <input name="passenger_first_name" required></label>
        <label>Last name <input name="passenger_last_name" required></label>
        <label>Email <input name="email" type="email" required></label>
        <label>Phone <input name="phone"></label>
        <label>Origin <input name="origin" placeholder="e.g. Lagos (LOS)" required></label>
        <label>Destination <input name="destination" placeholder="e.g. London (LHR)" required></label>
        <label>Departure date <input name="departure_date" type="date" required></label>
        <label>Quote amount <input name="quote_amount" type="number" min="0" step="0.01"></label>
        <label>Booking status
          <select name="status">${statuses.map(s =>
            `<option value="${s}" ${s === "confirmed" ? "selected" : ""}>${safe(statusNames[s])}</option>`
          ).join("")}</select>
        </label>
        <label>Payment status
          <select name="payment_status">
            <option value="unpaid">unpaid</option>
            <option value="paid">paid</option>
            <option value="refunded">refunded</option>
          </select>
        </label>
        <label>Flight number <input name="flight_number" placeholder="e.g. SV-104"></label>
        <label>Ticket number <input name="ticket_number"></label>
        <label>Notes <input name="notes" placeholder="Cabin class, baggage, etc."></label>
        <button class="button button-primary" type="submit">Create Booking</button>
      </div>
    </form>
  `;

  list.parentNode.insertBefore(wrapper, list);

  const form = wrapper.querySelector("#new-booking-form");
  wrapper.querySelector("#toggle-new-booking").addEventListener("click", () => {
    form.hidden = !form.hidden;
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    message.textContent = "Creating booking…";
    try {
      const raw = Object.fromEntries(new FormData(form));
      const payload = {
        tracking_reference: generateReference(),
        passenger_first_name: raw.passenger_first_name.trim(),
        passenger_last_name: raw.passenger_last_name.trim(),
        email: raw.email.trim(),
        phone: raw.phone.trim() || null,
        origin: raw.origin.trim(),
        destination: raw.destination.trim(),
        departure_date: raw.departure_date,
        quote_amount: raw.quote_amount ? Number(raw.quote_amount) : null,
        status: raw.status,
        payment_status: raw.payment_status,
        flight_number: raw.flight_number.trim() || null,
        ticket_number: raw.ticket_number.trim() || null,
        notes: raw.notes.trim() || null
      };

      const { error } = await supabase.from("bookings").insert([payload]);
      if (error) throw error;

      form.reset();
      await loadBookings();
      message.textContent = `Booking created (${payload.tracking_reference}).`;
    } catch (error) {
      message.textContent = error.message;
    }
  });
}

function openReceipt(b) {
  const win = window.open("", "_blank", "width=800,height=900");
  if (!win) return alert("Please allow pop-ups to generate receipts.");

  const amount = b.quote_amount != null ? `$${Number(b.quote_amount).toFixed(2)}` : "Pending";
  const statusLabel = statusNames[b.status] || b.status;

  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Flight Receipt - ${safe(b.tracking_reference)}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; background: #f3f6f9; color: #0f172a; margin: 0; padding: 32px; }
        .card { max-width: 680px; margin: 0 auto; background: #fff; border-radius: 12px; padding: 36px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
        .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; }
        .brand { font-size: 24px; font-weight: 800; color: #0f172a; }
        .badge { background: #e0f2fe; color: #0369a1; padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 600; text-transform: uppercase; }
        .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 24px; }
        .label { font-size: 12px; text-transform: uppercase; color: #64748b; letter-spacing: 0.04em; margin-bottom: 4px; }
        .value { font-size: 15px; font-weight: 600; }
        .total-box { margin-top: 28px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px 20px; display: flex; justify-content: space-between; align-items: center; }
        .total-amount { font-size: 24px; font-weight: 800; color: #0f172a; }
        .actions { text-align: center; margin-top: 24px; }
        button { background: #0f172a; color: #fff; border: none; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
        @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; } .actions { display: none; } }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div>
            <div class="brand">SkyVero</div>
            <div style="color:#64748b; font-size:13px;">Official Flight Booking Receipt</div>
          </div>
          <div class="badge">${safe(b.payment_status || "unpaid")}</div>
        </div>
        <div class="grid">
          <div><div class="label">Passenger Name</div><div class="value">${safe(b.passenger_first_name)} ${safe(b.passenger_last_name)}</div></div>
          <div><div class="label">Booking Reference</div><div class="value">${safe(b.tracking_reference)}</div></div>
          <div><div class="label">Route</div><div class="value">${safe(b.origin)} → ${safe(b.destination)}</div></div>
          <div><div class="label">Departure Date</div><div class="value">${safe(b.departure_date)}</div></div>
          <div><div class="label">Flight Number</div><div class="value">${safe(b.flight_number || "TBA")}</div></div>
          <div><div class="label">Ticket Number</div><div class="value">${safe(b.ticket_number || "Pending")}</div></div>
          <div><div class="label">Booking Status</div><div class="value">${safe(statusLabel)}</div></div>
          <div><div class="label">Payment Reference</div><div class="value">${safe(b.payment_reference || "—")}</div></div>
          <div><div class="label">Email</div><div class="value">${safe(b.email)}</div></div>
          <div><div class="label">Phone</div><div class="value">${safe(b.phone || "—")}</div></div>
        </div>
        <div class="total-box">
          <div>
            <div class="label">Total Amount</div>
            <div style="font-size:13px; color:#64748b;">Notes: ${safe(b.notes || "Standard fare")}</div>
          </div>
          <div class="total-amount">${safe(amount)}</div>
        </div>
        <div style="margin-top:24px; font-size:12px; color:#64748b; text-align:center;">
          Issued on ${new Date().toLocaleDateString()} · Thank you for booking with SkyVero.
        </div>
        <div class="actions">
          <button onclick="window.print()">Print / Save as PDF</button>
        </div>
      </div>
    </body>
    </html>
  `);
  win.document.close();
}

function openBoardingPass(b) {
  const seat = prompt("Enter Seat (e.g. 12A):", "12A") || "12A";
  const gate = prompt("Enter Gate (e.g. B4):", "TBA") || "TBA";
  const boardingTime = prompt("Enter Boarding Time (e.g. 10:30 AM):", "TBA") || "TBA";

  const win = window.open("", "_blank", "width=860,height=520");
  if (!win) return alert("Please allow pop-ups to generate boarding passes.");

  win.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Boarding Pass - ${safe(b.tracking_reference)}</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; background: #e2e8f0; margin: 0; padding: 32px; display: flex; flex-direction: column; align-items: center; }
        .pass { display: flex; width: 760px; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.12); }
        .main { flex: 2.2; padding: 24px 28px; border-right: 2px dashed #cbd5e1; }
        .stub { flex: 1; padding: 24px; background: #f8fafc; display: flex; flex-direction: column; justify-content: space-between; }
        .top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
        .brand { font-size: 20px; font-weight: 800; color: #0f172a; }
        .route { display: flex; align-items: center; gap: 16px; margin: 16px 0; }
        .city { font-size: 24px; font-weight: 800; color: #0f172a; }
        .plane { font-size: 18px; color: #0369a1; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 20px; }
        .label { font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
        .val { font-size: 15px; font-weight: 700; color: #0f172a; margin-top: 2px; }
        .barcode { height: 48px; margin-top: 16px; background: repeating-linear-gradient(90deg, #0f172a 0px, #0f172a 2px, transparent 2px, transparent 4px, #0f172a 4px, #0f172a 7px, transparent 7px, transparent 9px); }
        .actions { margin-top: 24px; }
        button { background: #0f172a; color: #fff; border: none; padding: 12px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
        @media print { body { background: #fff; padding: 0; } .pass { box-shadow: none; border: 1px solid #cbd5e1; } .actions { display: none; } }
      </style>
    </head>
    <body>
      <div class="pass">
        <div class="main">
          <div class="top">
            <div class="brand">SkyVero</div>
            <div style="font-size:12px; font-weight:700; color:#0369a1; text-transform:uppercase;">Boarding Pass</div>
          </div>
          <div class="label">Passenger</div>
          <div class="val" style="font-size:19px;">${safe(b.passenger_first_name)} ${safe(b.passenger_last_name)}</div>
          <div class="route">
            <div class="city">${safe(b.origin)}</div>
            <div class="plane">→</div>
            <div class="city">${safe(b.destination)}</div>
          </div>
          <div class="grid">
            <div><div class="label">Flight</div><div class="val">${safe(b.flight_number || "TBA")}</div></div>
            <div><div class="label">Date</div><div class="val">${safe(b.departure_date)}</div></div>
            <div><div class="label">Boarding</div><div class="val">${safe(boardingTime)}</div></div>
            <div><div class="label">Gate</div><div class="val">${safe(gate)}</div></div>
            <div><div class="label">Seat</div><div class="val">${safe(seat)}</div></div>
            <div><div class="label">Reference</div><div class="val">${safe(b.tracking_reference)}</div></div>
          </div>
          <div class="barcode"></div>
        </div>
        <div class="stub">
          <div>
            <div class="brand" style="font-size:16px; margin-bottom:14px;">SkyVero</div>
            <div class="label">Passenger</div>
            <div class="val" style="margin-bottom:10px;">${safe(b.passenger_first_name)} ${safe(b.passenger_last_name)}</div>
            <div class="label">Route</div>
            <div class="val" style="margin-bottom:10px;">${safe(b.origin)} → ${safe(b.destination)}</div>
            <div class="label">Flight / Seat</div>
            <div class="val" style="margin-bottom:10px;">${safe(b.flight_number || "TBA")} / ${safe(seat)}</div>
            <div class="label">Ticket #</div>
            <div class="val">${safe(b.ticket_number || "Pending")}</div>
          </div>
          <div class="barcode" style="height:36px;"></div>
        </div>
      </div>
      <div class="actions">
        <button onclick="window.print()">Print / Save Boarding Pass</button>
      </div>
    </body>
    </html>
  `);
  win.document.close();
}

async function loadBookings() {
  injectNewBookingForm();
  const { bookings } = await api("admin-list");
  currentBookings = bookings || [];

  if (!currentBookings.length) {
    list.innerHTML = '<article class="admin-booking"><p>No quote requests yet.</p></article>';
    return;
  }

  list.innerHTML = currentBookings.map(b => `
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
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
            <button class="button button-primary" type="submit">Save updates</button>
            <button class="button btn-receipt" type="button" data-id="${safe(b.id)}">Receipt</button>
            <button class="button btn-boarding" type="button" data-id="${safe(b.id)}">Boarding Pass</button>
            <button class="button btn-delete" type="button" data-id="${safe(b.id)}" style="background:#fee2e2; color:#991b1b;">Delete</button>
          </div>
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

list.addEventListener("click", async event => {
  const id = event.target.dataset.id;
  if (!id) return;
  const booking = currentBookings.find(b => String(b.id) === String(id));

  if (event.target.matches(".btn-receipt") && booking) {
    openReceipt(booking);
  } else if (event.target.matches(".btn-boarding") && booking) {
    openBoardingPass(booking);
  } else if (event.target.matches(".btn-delete") && booking) {
    if (!confirm(`Delete booking ${booking.tracking_reference}?`)) return;
    message.textContent = "Deleting…";
    try {
      const { error } = await supabase.from("bookings").delete().eq("id", id);
      if (error) throw error;
      await loadBookings();
      message.textContent = "Booking deleted.";
    } catch (error) {
      message.textContent = error.message;
    }
  }
});
