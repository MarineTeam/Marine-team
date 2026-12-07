import { ApiError } from "@/lib/api-guard";

/**
 * The three calls paid events make to the payment processor: open a hosted
 * checkout, close one, and refund a payment.
 *
 * Written against the processor's HTTP API directly rather than through its
 * SDK, as the webhook check in lib/giving.ts is, and for the same reason: three
 * form posts don't justify a payment library in every serverless function.
 *
 * Nothing about a card passes through here. A checkout is opened with an
 * amount and a description, the person pays on the processor's own page, and
 * the webhook says what happened. The key this needs can be a restricted one
 * that may only write checkouts and refunds — see .env.example.
 */

const API = "https://api.stripe.com/v1";

/** Whether a key is configured. Paid events stay off without one. */
export function paymentsConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.GIVING_WEBHOOK_SECRET);
}

async function post(path: string, form: URLSearchParams, idempotencyKey?: string) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new ApiError(503, "payments_off", "Paying online isn't set up.");

  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
        // Retrying a refund that timed out must not refund twice.
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body: form.toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ApiError(502, "payments_unreachable", "Couldn't reach the payment page. Try again in a minute.");
  }

  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const error = body.error as { message?: unknown; code?: unknown } | undefined;
    // The processor's message is for whoever reads the logs; the person in
    // front of the screen gets one that doesn't leak account details.
    console.error("Payment processor refused", path, response.status, error?.code, error?.message);
    throw new ApiError(502, "payments_refused", "The payment processor turned that down. Try again, or ask the church office.");
  }
  return body;
}

/** Opens a hosted checkout, returning its id and the page to send them to. */
export async function openCheckout(form: URLSearchParams): Promise<{ id: string; url: string }> {
  const body = await post("/checkout/sessions", form);
  if (typeof body.id !== "string" || typeof body.url !== "string") {
    throw new ApiError(502, "payments_refused", "The payment page didn't open. Try again in a minute.");
  }
  return { id: body.id, url: body.url };
}

/**
 * Closes a checkout that is no longer wanted, so it can't be paid as well as
 * its replacement. Best effort: one that has already closed, or already been
 * paid, refuses — and a payment that slipped through is shown as due back.
 */
export async function closeCheckout(id: string): Promise<void> {
  try {
    await post(`/checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams());
  } catch {
    // Nothing to do: see above.
  }
}

/** Refunds part or all of a payment. */
export async function refundPayment(
  paymentRef: string,
  amount: number,
  idempotencyKey: string,
): Promise<{ id: string; amount: number }> {
  const form = new URLSearchParams({ payment_intent: paymentRef, amount: String(amount) });
  const body = await post("/refunds", form, idempotencyKey);
  return {
    id: typeof body.id === "string" ? body.id : "",
    amount: typeof body.amount === "number" ? body.amount : amount,
  };
}
