import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const siteOrigin = Deno.env.get("SITE_ORIGIN")!;
const db = createClient(url, serviceKey);

const statuses = new Set([
  "request_received", "quote_sent", "reservation_pending", "confirmed",
  "ticketed", "checked_in", "boarding", "in_flight", "landed",
  "delayed", "cancelled",
]);

const cors = {
  "Access-Control-Allow-Origin": siteOrigin,
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: cors });
}
function clean(value: unknown, max = 180): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function fail(message: string, status = 400) {
  return reply({ error: message }, status);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return fail("Method not allowed.", 405);

  try {
    const body = await req.json();
    const action = clean(body.action, 32);

    if (action === "request") {
      const first = clean(body.firstName, 80);
      const last = clean(body.lastName, 80).toLowerCase();
      const email = clean(body.email, 180);
      const phone = clean(body.phone, 40);
      const origin = clean(body.origin, 100);
      const destination = clean(body.destination, 100);
      const date = clean(body.departureDate, 10);
      const notes = clean(body.notes, 1000);

      if (!first || !last || !origin || !destination || !date ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          origin.toLowerCase() === destination.toLowerCase()) {
        return fail("Check the required fields and try again.");
      }

      const { data, error } = await db.from("bookings").insert({
        passenger_first_name: first,
        passenger_last_name: last,
        email, phone, origin, destination,
        departure_date: date, notes,
      }).select("tracking_reference").single();

      if (error) throw error;
      return reply({ reference: data.tracking_reference });
    }

    if (action === "track") {
      const reference = clean(body.reference, 30).toUpperCase();
      const last = clean(body.lastName, 80).toLowerCase();
      if (!reference || !last) return fail("Enter your reference and last name.");

      const { data, error } = await db.from("bookings")
        .select("tracking_reference, passenger_first_name, passenger_last_name, origin, destination, departure_date, status, quote_amount, updated_at")
        .eq("tracking_reference", reference)
        .eq("passenger_last_name", last)
        .maybeSingle();

      if (error) throw error;
      if (!data) return fail("No matching booking was found.", 404);
      return reply({ booking: data });
    }

    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return fail("Admin sign-in required.", 401);

    const { data: authData, error: authError } = await db.auth.getUser(token);
    if (authError || !authData.user) return fail("Admin sign-in required.", 401);

    const { data: admin, error: adminError } = await db.from("admins")
      .select("user_id").eq("user_id", authData.user.id).maybeSingle();

    if (adminError) throw adminError;
    if (!admin) return fail("Admin access required.", 403);

    if (action === "admin-list") {
      const { data, error } = await db.from("bookings").select("*")
        .order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return reply({ bookings: data });
    }

    if (action === "admin-update") {
      const id = clean(body.id, 50);
      const status = clean(body.status, 32);
      const paymentStatus = clean(body.paymentStatus, 20);
      const paymentReference = clean(body.paymentReference, 100);
      const quoteAmount = body.quoteAmount === "" || body.quoteAmount == null
        ? null : Number(body.quoteAmount);

      if (!id || !statuses.has(status)) return fail("Invalid booking or status.");
      if (!["unpaid", "paid", "refunded"].includes(paymentStatus)) {
        return fail("Invalid payment status.");
      }
      if (quoteAmount !== null && (!Number.isFinite(quoteAmount) || quoteAmount < 0)) {
        return fail("Enter a valid quote amount.");
      }
      if (paymentStatus === "paid" && !paymentReference) {
        return fail("Enter the verified payment reference before marking paid.");
      }

      const changes = {
        status,
        quote_amount: quoteAmount,
        payment_status: paymentStatus,
        payment_reference: paymentReference || null,
        supplier_reference: clean(body.supplierReference, 100) || null,
        ticket_number: clean(body.ticketNumber, 100) || null,
        flight_number: clean(body.flightNumber, 30) || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await db.from("bookings").update(changes).eq("id", id);
      if (error) throw error;
      return reply({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error(error);
    return fail("The request could not be completed.", 500);
  }
});
