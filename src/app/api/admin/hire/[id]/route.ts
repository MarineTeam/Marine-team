import { NextRequest, NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/lib/api-guard";
import { hireAdmin, hireChangeSchema } from "@/lib/hire-guard";
import { hireDetail, moveDeposit, moveHire, payInvoice, raiseInvoice, setHirer, updateHire } from "@/lib/hire-query";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Params) {
  try {
    await hireAdmin();
    return NextResponse.json(await hireDetail((await params).id));
  } catch (error) {
    return errorResponse(error);
  }
}

/** Everything done to a hire: its terms, where it's got to, its hirer, the invoice and the deposit. */
export async function PATCH(request: NextRequest, { params }: Params) {
  try {
    const user = await hireAdmin();
    const { id } = await params;
    const change = hireChangeSchema.parse(await request.json());
    switch (change.action) {
      case "update":
        return NextResponse.json(await updateHire(id, { rate: change.rate, deposit: change.deposit, fundId: change.fundId, notes: change.notes, resourceId: change.resourceId }, user));
      case "move":
        return NextResponse.json(await moveHire(id, change.to, { reason: change.reason, tell: change.tell }, user));
      case "hirer":
        if (change.create) return NextResponse.json(await setHirer(id, { create: true }));
        if (change.hirerId === undefined) throw new ApiError(400, "bad_request", "Invalid request");
        return NextResponse.json(await setHirer(id, { hirerId: change.hirerId }));
      case "invoice":
        return NextResponse.json(await raiseInvoice(id, { send: change.send }, user));
      case "pay":
        return NextResponse.json(await payInvoice(id, { paid: true, paidOn: change.paidOn, method: change.method }, user));
      case "unpay":
        return NextResponse.json(await payInvoice(id, { paid: false }, user));
      case "deposit":
        return NextResponse.json(await moveDeposit(id, { to: change.to, on: change.on, note: change.note }, user));
    }
  } catch (error) {
    return errorResponse(error);
  }
}
