const apiUrl = `${window.SKYVERO.supabaseUrl}/functions/v1/skyvero-api`;

document.querySelectorAll("[data-year]").forEach(el => {
  el.textContent = new Date().getFullYear();
});

async function callApi(payload) {
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "We couldn’t complete that request.");
  return result;
}

const requestForm = document.querySelector("#request-form");
if (requestForm) {
  requestForm.addEventListener("submit", async event => {
    event.preventDefault();
    const output = document.querySelector("#request-result");
    output.textContent = "Sending your request…";
    try {
      const values = Object.fromEntries(new FormData(requestForm));
      const result = await callApi({ action: "request", ...values });
      output.textContent = `Request received. Your SkyVero reference is ${result.reference}. Keep it to track your request.`;
      requestForm.reset();
    } catch (error) {
      output.textContent = error.message;
    }
  });
}

const trackForm = document.querySelector("#track-form");
if (trackForm) {
  trackForm.addEventListener("submit", async event => {
    event.preventDefault();
    const output = document.querySelector("#track-result");
    output.replaceChildren();
    output.textContent = "Looking up your booking…";
    try {
      const values = Object.fromEntries(new FormData(trackForm));
      const { booking: b } = await callApi({ action: "track", ...values });
      output.replaceChildren();

      const states = {
        request_received: "Request received", quote_sent: "Quote sent",
        reservation_pending: "Reservation pending", confirmed: "Booking confirmed",
        ticketed: "Ticketed", checked_in: "Checked in", boarding: "Boarding",
        in_flight: "In flight", landed: "Landed", delayed: "Delayed", cancelled: "Cancelled"
      };
      const card = document.createElement("div");
      card.className = "booking-result";
      const title = document.createElement("h3");
      title.textContent = `${b.origin} → ${b.destination}`;
      card.append(title);

      [
        ["SkyVero reference", b.tracking_reference],
        ["Passenger", `${b.passenger_first_name} ${b.passenger_last_name}`],
        ["Departure", b.departure_date],
        ["Status", states[b.status] || "Update available"],
        ["Last updated", new Date(b.updated_at).toLocaleString()],
        ["Quote", b.quote_amount == null ? "Not quoted yet" : `$${Number(b.quote_amount).toFixed(2)}`]
      ].forEach(([label, value]) => {
        const row = document.createElement("p");
        row.textContent = `${label}: ${value}`;
        card.append(row);
      });
      output.append(card);
    } catch (error) {
      output.textContent = error.message;
    }
  });
}

const email = window.SKYVERO.supportEmail;
if (email) {
  ["support-email", "footer-email"].forEach(id => {
    const link = document.getElementById(id);
    if (link) {
      link.textContent = email;
      link.href = `mailto:${email}`;
    }
  });
}
