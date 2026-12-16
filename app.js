const apiUrl = `${window.SKYVERO.supabaseUrl}/functions/v1/skyvero-api`;
document.querySelector("#year").textContent = new Date().getFullYear();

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
requestForm.addEventListener("submit", async event => {
  event.preventDefault();
  const output = document.querySelector("#request-result");
  output.textContent = "Sending your request…";
  try {
    const data = Object.fromEntries(new FormData(requestForm));
    const result = await callApi({ action: "request", ...data });
    output.textContent = `Request received. Your SkyVero reference is ${result.reference}. Keep it to track this request.`;
    requestForm.reset();
  } catch (error) {
    output.textContent = error.message;
  }
});

const trackForm = document.querySelector("#track-form");
trackForm.addEventListener("submit", async event => {
  event.preventDefault();
  const output = document.querySelector("#track-result");
  output.replaceChildren();
  output.textContent = "Looking up your booking…";
  try {
    const data = Object.fromEntries(new FormData(trackForm));
    const { booking: b } = await callApi({ action: "track", ...data });
    output.replaceChildren();

    const card = document.createElement("div");
    card.className = "booking-result";
    const title = document.createElement("h3");
    title.textContent = `${b.origin} → ${b.destination}`;
    card.append(title);

    const states = {
      request_received: "Request received",
      quote_sent: "Quote sent",
      reservation_pending: "Reservation pending",
      confirmed: "Booking confirmed",
      ticketed: "Ticketed",
      checked_in: "Checked in",
      boarding: "Boarding",
      in_flight: "In flight",
      landed: "Landed",
      delayed: "Delayed",
      cancelled: "Cancelled"
    };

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

function setContactLink(id, value, scheme) {
  const link = document.getElementById(id);
  if (!link || !value) return;
  link.textContent = value;
  link.href = `${scheme}:${value}`;
}
setContactLink("support-email", window.SKYVERO.supportEmail, "mailto");
setContactLink("footer-email", window.SKYVERO.supportEmail, "mailto");
if (window.SKYVERO.supportPhone) {
  const phone = window.SKYVERO.supportPhone;
  const link = document.getElementById("support-phone");
  link.textContent = phone;
  link.href = `tel:${phone.replace(/[^\d+]/g, "")}`;
}
