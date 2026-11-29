import type { BillItem, PaymentAllocation, PaymentStatus } from '../types/udhaar.ts';

export interface BillCalculationInput {
  items: Array<{
    name: string;
    quantity: number;
    unit: string;
    unitPricePaise: number;
  }>;
  discountPaise: number;
  initialPaymentPaise?: number;
}

export interface BillCalculationOutput {
  items: BillItem[];
  subtotalPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
  paymentStatus: PaymentStatus;
}

export function calculateBillTotals(input: BillCalculationInput): BillCalculationOutput {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Bill must contain at least one product item.');
  }

  const normalizedItems: BillItem[] = input.items.map((item) => {
    const qty = Number(item.quantity);
    const unitPrice = Math.round(Number(item.unitPricePaise));
    if (!item.name || !item.name.trim()) {
      throw new Error('Each item must have a product name.');
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid quantity for ${item.name}.`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid unit price for ${item.name}.`);
    }
    const totalPricePaise = Math.round(qty * unitPrice);
    return {
      name: item.name.trim(),
      quantity: qty,
      unit: (item.unit || 'pcs').trim(),
      unitPricePaise: unitPrice,
      totalPricePaise,
    };
  });

  const subtotalPaise = normalizedItems.reduce((sum, item) => sum + item.totalPricePaise, 0);
  const rawDiscount = Math.max(0, Math.round(Number(input.discountPaise || 0)));
  const discountPaise = Math.min(rawDiscount, subtotalPaise);
  const totalAmountPaise = Math.max(0, subtotalPaise - discountPaise);

  const rawInitialPaid = Math.max(0, Math.round(Number(input.initialPaymentPaise || 0)));
  const paidAmountPaise = Math.min(rawInitialPaid, totalAmountPaise);
  const outstandingPaise = Math.max(0, totalAmountPaise - paidAmountPaise);

  let paymentStatus: PaymentStatus = 'unpaid';
  if (outstandingPaise === 0) {
    paymentStatus = 'paid';
  } else if (paidAmountPaise > 0) {
    paymentStatus = 'partial';
  }

  return {
    items: normalizedItems,
    subtotalPaise,
    discountPaise,
    totalAmountPaise,
    paidAmountPaise,
    outstandingPaise,
    paymentStatus,
  };
}

export interface OpenBillForAllocation {
  id: string;
  billNumber: string;
  billDateIso: string;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
}

export interface PaymentAllocationInput {
  amountPaise: number;
  openBills: OpenBillForAllocation[];
  manualAllocations?: Array<{ billId: string; allocatedPaise: number }>;
}

export interface PaymentAllocationResult {
  amountPaise: number;
  allocations: PaymentAllocation[];
  updatedBills: Array<{
    id: string;
    paidAmountPaise: number;
    outstandingPaise: number;
    paymentStatus: PaymentStatus;
  }>;
  unallocatedPaise: number;
}

export function allocatePaymentAcrossBills(
  input: PaymentAllocationInput
): PaymentAllocationResult {
  const amountPaise = Math.round(Number(input.amountPaise));
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw new Error('Payment amount must be greater than zero.');
  }

  const billMap = new Map<string, OpenBillForAllocation>();
  for (const bill of input.openBills) {
    if (bill.outstandingPaise > 0) {
      billMap.set(bill.id, bill);
    }
  }

  const allocations: PaymentAllocation[] = [];
  const updatedBills: PaymentAllocationResult['updatedBills'] = [];
  let remaining = amountPaise;

  if (input.manualAllocations && input.manualAllocations.length > 0) {
    let totalRequested = 0;
    for (const reqAlloc of input.manualAllocations) {
      const amt = Math.round(Number(reqAlloc.allocatedPaise));
      if (amt <= 0) continue;
      totalRequested += amt;
      const bill = billMap.get(reqAlloc.billId);
      if (!bill) {
        throw new Error(`Bill ${reqAlloc.billId} is not open for allocation.`);
      }
      if (amt > bill.outstandingPaise) {
        throw new Error(`Allocated amount exceeds outstanding balance on ${bill.billNumber}.`);
      }
      allocations.push({
        billId: bill.id,
        billNumber: bill.billNumber,
        allocatedPaise: amt,
      });
      const newPaid = bill.paidAmountPaise + amt;
      const newOutstanding = Math.max(0, bill.outstandingPaise - amt);
      updatedBills.push({
        id: bill.id,
        paidAmountPaise: newPaid,
        outstandingPaise: newOutstanding,
        paymentStatus: newOutstanding === 0 ? 'paid' : 'partial',
      });
      remaining -= amt;
    }
    if (totalRequested > amountPaise) {
      throw new Error('Sum of bill allocations cannot exceed total payment amount.');
    }
  } else {
    // FIFO oldest-first automatic allocation
    const sortedBills = [...billMap.values()].sort((a, b) =>
      a.billDateIso.localeCompare(b.billDateIso)
    );
    for (const bill of sortedBills) {
      if (remaining <= 0) break;
      const apply = Math.min(remaining, bill.outstandingPaise);
      if (apply > 0) {
        allocations.push({
          billId: bill.id,
          billNumber: bill.billNumber,
          allocatedPaise: apply,
        });
        const newPaid = bill.paidAmountPaise + apply;
        const newOutstanding = Math.max(0, bill.outstandingPaise - apply);
        updatedBills.push({
          id: bill.id,
          paidAmountPaise: newPaid,
          outstandingPaise: newOutstanding,
          paymentStatus: newOutstanding === 0 ? 'paid' : 'partial',
        });
        remaining -= apply;
      }
    }
  }

  return {
    amountPaise,
    allocations,
    updatedBills,
    unallocatedPaise: Math.max(0, remaining),
  };
}

export function computeCustomerLedgerSummary(params: {
  bills: Array<{ totalAmountPaise: number; isReversed: boolean }>;
  payments: Array<{ amountPaise: number; isReversed: boolean }>;
  adjustments: Array<{ amountPaise: number; type: string }>;
}) {
  // Formula: Total Outstanding = Total Valid Credit Bills - Total Allocated Payments - Valid Adjustments
  const totalValidCreditPaise = params.bills
    .filter((b) => !b.isReversed)
    .reduce((sum, b) => sum + Math.round(b.totalAmountPaise), 0);

  const totalValidPaidPaise = params.payments
    .filter((p) => !p.isReversed)
    .reduce((sum, p) => sum + Math.round(p.amountPaise), 0);

  const totalValidAdjustmentsPaise = params.adjustments
    .filter((a) => a.type === 'credit_note' || a.type === 'waiver')
    .reduce((sum, a) => sum + Math.round(a.amountPaise), 0);

  const outstandingPaise = Math.max(
    0,
    totalValidCreditPaise - totalValidPaidPaise - totalValidAdjustmentsPaise
  );

  return {
    totalValidCreditPaise,
    totalValidPaidPaise,
    totalValidAdjustmentsPaise,
    outstandingPaise,
  };
}
