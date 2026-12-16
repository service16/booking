const endpoint = `${window.SKYVERO.supabaseUrl}/functions/v1/skyvero-api`;
const requestForm = document.querySelector("#request-form");
const trackForm = document.querySelector("#track-form");
document.querySelector("#year").textContent = new Date().getFullYear();

async function callApi(payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}

requestForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const result = document.querySelector("#request-result");
  result.textContent = "Sending…";
  try {
    const data = Object.fromEntries(new FormData(requestForm));
    const response = await callApi({ action: "request", ...data });
    result.textContent = `Request received. Your SkyVero reference is ${response.reference}. Keep it to track your request.`;
    requestForm.reset();
  } catch (error) {
    result.textContent = error.message;
  }
});

trackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const result = document.querySelector("#track-result");
  result.textContent = "Searching…";
  try {
    const data = Object.fromEntries(new FormData(trackForm));
    const response = await callApi({ action: "track", ...data });
    const b = response.booking;
    result.innerHTML = "";
    const card = document.createElement("div");
    card.className = "booking-result";
    const title = document.createElement("h3");
    title.textContent = `${b.origin} → ${b.destination}`;
    card.append(title);
    [
      ["Reference", b.tracking_reference],
      ["Passenger", `${b.passenger_first_name} ${b.passenger_last_name}`],
      ["Departure", b.departure_date],
      ["Status", b.status.replaceAll("_", " ")],
      ["Last updated", new Date(b.updated_at).toLocaleString()],
      ["Quote", b.quote_amount == null ? "Not quoted yet" : `$${Number(b.quote_amount).toFixed(2)}`]
    ].forEach(([label, value]) => {
      const p = document.createElement("p");
      p.textContent = `${label}: ${value}`;
      card.append(p);
    });
    result.append(card);
  } catch (error) {
    result.textContent = error.message;
  }
});
