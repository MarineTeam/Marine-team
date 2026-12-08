import { describe, expect, it } from "vitest";
import {
  afterPayment,
  amountFor,
  checkoutExpiry,
  checkoutForm,
  holdIsLive,
  isPaid,
  isTicketSession,
  parsePrice,
  positionOf,
  priceProblem,
  promotedHold,
  readChargeRefund,
  readTicketCheckout,
  readTicketExpiry,
  signupHold,
  takesPlace,
  priceText,
  ticketMoney,
} from "./tickets";

const now = new Date("2026-12-07T12:00:00Z");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

describe("isPaid and priceProblem", () => {
  it("treats no price and a zero price as free", () => {
    expect(isPaid({ price: null })).toBe(false);
    expect(isPaid({ price: 0 })).toBe(false);
    expect(isPaid({ price: 500 })).toBe(true);
  });

  it("accepts blank, and any whole number of pence the processor will take", () => {
    expect(priceProblem(null)).toBeNull();
    expect(priceProblem(30)).toBeNull();
    expect(priceProblem(1250)).toBeNull();
  });

  it("refuses less than 30p, fractions of a penny and an extra zero or three", () => {
    expect(priceProblem(29)).toMatch(/30p/);
    expect(priceProblem(0)).toMatch(/30p/);
    expect(priceProblem(12.5)).toMatch(/pounds and pence/);
    expect(priceProblem(1_000_001)).toMatch(/too high/);
  });
});

describe("parsePrice and priceText", () => {
  it("reads pounds, pounds and pence, and a pound sign", () => {
    expect(parsePrice("12")).toEqual({ pence: 1200 });
    expect(parsePrice("12.5")).toEqual({ pence: 1250 });
    expect(parsePrice(" £12.50 ")).toEqual({ pence: 1250 });
    expect(parsePrice("0.30")).toEqual({ pence: 30 });
  });

  it("reads blank and zero as free", () => {
    expect(parsePrice("")).toEqual({ pence: null });
    expect(parsePrice("0")).toEqual({ pence: null });
    expect(parsePrice("0.00")).toEqual({ pence: null });
  });

  it("refuses what it can't read rather than guessing", () => {
    expect(parsePrice("12.345")).toBeNull();
    expect(parsePrice("1e3")).toBeNull();
    expect(parsePrice("-5")).toBeNull();
    expect(parsePrice("twelve")).toBeNull();
    expect(parsePrice("12,50")).toBeNull();
  });

  it("writes pence back the way they'd be typed", () => {
    expect(priceText(1250)).toBe("12.50");
    expect(priceText(30)).toBe("0.30");
    expect(priceText(null)).toBe("");
  });

  it("shows an amount in pounds", () => {
    expect(ticketMoney(1250)).toBe("£12.50");
  });
});

describe("amountFor", () => {
  it("charges for every place, guests included", () => {
    expect(amountFor(1000, 0)).toBe(1000);
    expect(amountFor(1000, 3)).toBe(4000);
  });

  it("never charges for fewer than one place", () => {
    expect(amountFor(1000, -2)).toBe(1000);
  });
});

describe("holds", () => {
  it("counts a hold only until it lapses", () => {
    const held = { status: "HELD", heldUntil: minutes(1) };
    expect(holdIsLive(held, now)).toBe(true);
    expect(holdIsLive(held, minutes(1))).toBe(false);
    expect(holdIsLive({ status: "HELD", heldUntil: null }, now)).toBe(false);
  });

  it("takes places for a confirmed sign-up and a live hold, and nothing else", () => {
    expect(takesPlace({ status: "GOING" }, now)).toBe(true);
    expect(takesPlace({ status: "HELD", heldUntil: minutes(5) }, now)).toBe(true);
    // Lapsed but not yet swept: the count is right before the tidy-up runs.
    expect(takesPlace({ status: "HELD", heldUntil: minutes(-1) }, now)).toBe(false);
    expect(takesPlace({ status: "WAITLIST" }, now)).toBe(false);
    expect(takesPlace({ status: "CANCELLED" }, now)).toBe(false);
  });

  it("holds a new sign-up for a little over the processor's half-hour minimum", () => {
    expect(signupHold(now)).toEqual(minutes(35));
  });

  it("gives somebody off the waiting list two days, but never past the start", () => {
    expect(promotedHold(now, minutes(60 * 24 * 7))).toEqual(minutes(48 * 60));
    expect(promotedHold(now, minutes(60 * 5))).toEqual(minutes(60 * 5));
  });

  it("still gives them a fair chance when the place appears just before the start", () => {
    expect(promotedHold(now, minutes(10))).toEqual(minutes(35));
  });
});

describe("checkoutExpiry", () => {
  it("closes the checkout with the hold where it can", () => {
    expect(checkoutExpiry(now, minutes(35))).toEqual(minutes(35));
  });

  it("keeps to the processor's half-hour minimum when the hold is nearly up", () => {
    expect(checkoutExpiry(now, minutes(5))).toEqual(minutes(31));
  });

  it("closes after a day at most, however long the hold", () => {
    expect(checkoutExpiry(now, minutes(48 * 60))).toEqual(minutes(23 * 60));
  });
});

describe("positionOf", () => {
  const paid = (amount: number, refunded = 0) => ({ amount, refunded });

  it("shows a held place's money as still to pay", () => {
    expect(positionOf({ status: "HELD", amountDue: 2000 }, [])).toEqual({
      paid: 0,
      refunded: 0,
      owes: 2000,
      outstanding: 2000,
      refundDue: 0,
    });
  });

  it("settles a paid place exactly", () => {
    expect(positionOf({ status: "GOING", amountDue: 2000 }, [paid(2000)])).toMatchObject({
      paid: 2000,
      outstanding: 0,
      refundDue: 0,
    });
  });

  it("owes back everything a cancelled sign-up paid", () => {
    expect(positionOf({ status: "CANCELLED", amountDue: 2000 }, [paid(2000)]).refundDue).toBe(2000);
  });

  it("owes back the second of two payments for one place", () => {
    expect(positionOf({ status: "GOING", amountDue: 2000 }, [paid(2000), paid(2000)]).refundDue).toBe(2000);
  });

  it("stops owing it once it has gone back", () => {
    const position = positionOf({ status: "CANCELLED", amountDue: 2000 }, [paid(2000, 2000)]);
    expect(position).toMatchObject({ paid: 0, refunded: 2000, refundDue: 0 });
  });

  it("handles part of a refund", () => {
    const position = positionOf({ status: "GOING", amountDue: 1500 }, [paid(2000, 500)]);
    expect(position).toMatchObject({ paid: 1500, refunded: 500, refundDue: 0 });
  });

  it("asks nothing of a place booked before the event had a price", () => {
    expect(positionOf({ status: "GOING", amountDue: null }, [])).toMatchObject({ owes: 0, refundDue: 0 });
  });
});

describe("afterPayment", () => {
  const live = { status: "HELD", amountDue: 2000, guests: 1, heldUntil: minutes(10) };
  const open = { now, over: false };

  it("turns a live hold, paid in full, into a place", () => {
    expect(afterPayment(live, 2000, 0, open)).toBe("GOING");
  });

  it("does nothing on less than the full amount", () => {
    expect(afterPayment(live, 1999, 10, open)).toBeNull();
  });

  it("still gives a lapsed hold the place if one is free", () => {
    const lapsed = { ...live, heldUntil: minutes(-5) };
    expect(afterPayment(lapsed, 2000, 2, open)).toBe("GOING");
    expect(afterPayment(lapsed, 2000, null, open)).toBe("GOING");
  });

  it("lets a lapsed hold go when its places have been taken", () => {
    expect(afterPayment({ ...live, heldUntil: minutes(-5) }, 2000, 1, open)).toBe("CANCELLED");
  });

  it("gives a cancelled sign-up its place back when there is room", () => {
    const cancelled = { ...live, status: "CANCELLED" };
    expect(afterPayment(cancelled, 2000, 5, open)).toBe("GOING");
    expect(afterPayment(cancelled, 2000, 1, open)).toBeNull();
  });

  it("doesn't let money jump the waiting list", () => {
    expect(afterPayment({ ...live, status: "WAITLIST" }, 2000, 5, open)).toBeNull();
  });

  it("leaves a place that is already confirmed alone", () => {
    expect(afterPayment({ ...live, status: "GOING" }, 4000, 5, open)).toBeNull();
  });

  it("confirms nothing once the event is over", () => {
    expect(afterPayment(live, 2000, 5, { now, over: true })).toBe("CANCELLED");
    expect(afterPayment({ ...live, status: "CANCELLED" }, 2000, 5, { now, over: true })).toBeNull();
  });

  it("confirms nothing that never had a price", () => {
    expect(afterPayment({ ...live, amountDue: null }, 2000, 5, open)).toBeNull();
  });
});

describe("checkoutForm", () => {
  const base = {
    registrationId: "reg_1",
    eventId: "evt_1",
    title: "Weekend away",
    amountDue: 9000,
    guests: 2,
    email: "ruth@example.test",
    payUrl: "https://church.example/events/pay/tok",
    expiresAt: new Date("2026-12-07T12:35:00Z"),
  };

  it("sells the places as a quantity at the price each", () => {
    const form = checkoutForm(base);
    expect(form.get("mode")).toBe("payment");
    expect(form.get("line_items[0][quantity]")).toBe("3");
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("3000");
    expect(form.get("line_items[0][price_data][currency]")).toBe("gbp");
    expect(form.get("line_items[0][price_data][product_data][name]")).toBe("Weekend away");
  });

  it("marks the checkout and the payment as a ticket for this sign-up", () => {
    const form = checkoutForm(base);
    expect(form.get("metadata[kind]")).toBe("ticket");
    expect(form.get("metadata[registration]")).toBe("reg_1");
    expect(form.get("metadata[event]")).toBe("evt_1");
    expect(form.get("payment_intent_data[metadata][registration]")).toBe("reg_1");
    expect(form.get("client_reference_id")).toBe("reg_1");
  });

  it("comes back to the pay page either way, and closes when the hold does", () => {
    const form = checkoutForm(base);
    expect(form.get("success_url")).toBe("https://church.example/events/pay/tok?paid=1");
    expect(form.get("cancel_url")).toBe("https://church.example/events/pay/tok");
    expect(form.get("expires_at")).toBe(String(Date.parse("2026-12-07T12:35:00Z") / 1000));
  });

  it("sells one line for the whole amount when it doesn't divide evenly", () => {
    const form = checkoutForm({ ...base, amountDue: 9001 });
    expect(form.get("line_items[0][quantity]")).toBe("1");
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("9001");
    expect(form.get("line_items[0][price_data][product_data][name]")).toBe("Weekend away (3 places)");
  });
});

describe("reading the processor's events", () => {
  const session = {
    id: "cs_1",
    amount_total: 2000,
    currency: "gbp",
    payment_status: "paid",
    payment_intent: "pi_1",
    metadata: { kind: "ticket", registration: "reg_1", event: "evt_1" },
    customer_details: { email: "ruth@example.test" },
    payment_method_details: { card: { last4: "4242" } },
  };
  const completed = { type: "checkout.session.completed", created: 1796000000, data: { object: session } };

  it("tells a ticket checkout from a gift", () => {
    expect(isTicketSession(session)).toBe(true);
    expect(isTicketSession({ metadata: { fund: "general" } })).toBe(false);
    expect(isTicketSession(null)).toBe(false);
  });

  it("reads a paid ticket checkout, and nothing about the card", () => {
    const read = readTicketCheckout(completed);
    expect(read).toEqual({
      externalId: "cs_1",
      registrationId: "reg_1",
      eventId: "evt_1",
      amount: 2000,
      currency: "GBP",
      paymentRef: "pi_1",
      paidAt: new Date(1796000000 * 1000),
    });
    expect(JSON.stringify(read)).not.toMatch(/4242|ruth/);
  });

  it("waits for the money on a checkout that completed unpaid", () => {
    const unpaid = { ...completed, data: { object: { ...session, payment_status: "unpaid" } } };
    expect(readTicketCheckout(unpaid)).toBeNull();
    const later = { type: "checkout.session.async_payment_succeeded", data: { object: session } };
    expect(readTicketCheckout(later)?.registrationId).toBe("reg_1");
  });

  it("ignores gifts and other events", () => {
    const gift = { ...completed, data: { object: { ...session, metadata: { fund: "general" } } } };
    expect(readTicketCheckout(gift)).toBeNull();
    expect(readTicketCheckout({ ...completed, type: "customer.created" })).toBeNull();
    expect(readTicketCheckout(null)).toBeNull();
  });

  it("refuses a checkout with no sensible amount", () => {
    const zero = { ...completed, data: { object: { ...session, amount_total: 0 } } };
    const fraction = { ...completed, data: { object: { ...session, amount_total: 10.5 } } };
    expect(readTicketCheckout(zero)).toBeNull();
    expect(readTicketCheckout(fraction)).toBeNull();
  });

  it("reads a ticket checkout closing unpaid", () => {
    expect(readTicketExpiry({ type: "checkout.session.expired", data: { object: session } })).toEqual({
      registrationId: "reg_1",
      checkoutId: "cs_1",
    });
    const gift = { type: "checkout.session.expired", data: { object: { id: "cs_2", metadata: {} } } };
    expect(readTicketExpiry(gift)).toBeNull();
  });

  it("reads a refund by both its references, with the running total", () => {
    const refund = {
      type: "charge.refunded",
      data: { object: { id: "ch_1", payment_intent: "pi_1", amount: 2000, amount_refunded: 500 } },
    };
    expect(readChargeRefund(refund)).toEqual({ references: ["pi_1", "ch_1"], refunded: 500 });
  });

  it("reads a refund with no usable total as unknown rather than zero", () => {
    const refund = { type: "charge.refunded", data: { object: { id: "ch_1" } } };
    expect(readChargeRefund(refund)).toEqual({ references: ["ch_1"], refunded: null });
    expect(readChargeRefund({ type: "charge.succeeded", data: { object: { id: "ch_1" } } })).toBeNull();
  });
});
