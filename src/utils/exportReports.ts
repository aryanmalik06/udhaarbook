import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type { Bill, Customer, Payment, Shop } from '../types/udhaar.ts';
import { formatDateReadable, formatPlainINR, paiseToRupees } from './currency.ts';

function formatPdfCurrency(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = safe / 100;
  const formatted =
    safe % 100 === 0
      ? rupees.toLocaleString('en-IN', { maximumFractionDigits: 0 })
      : rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Rs. ${formatted}`;
}

export function exportCustomerStatementPDF(params: {
  shopName: string;
  shopPhone?: string;
  shopAddress?: string;
  customerName: string;
  customerCode: string;
  customerMobile: string;
  totalCreditPaise: number;
  totalPaidPaise: number;
  outstandingPaise: number;
  bills: Array<{
    billNumber: string;
    billDateIso: string;
    totalAmountPaise: number;
    paidAmountPaise: number;
    outstandingPaise: number;
    paymentStatus: string;
    isReversed: boolean;
    items: Array<{ name: string; quantity: number; unit: string; totalPricePaise: number }>;
  }>;
  payments: Array<{
    paymentNumber: string;
    paymentDateIso: string;
    amountPaise: number;
    method: string;
    upiRef?: string;
    isReversed: boolean;
  }>;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(22, 163, 74);
  doc.text('UdhaarBook Customer Statement', 40, y);

  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Shop: ${params.shopName}${params.shopPhone ? `  |  Phone: ${params.shopPhone}` : ''}`, 40, y);
  if (params.shopAddress) {
    y += 14;
    doc.text(`Address: ${params.shopAddress}`, 40, y);
  }

  y += 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(40, y, 555, y);

  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Customer: ${params.customerName} (${params.customerCode})`, 40, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Mobile: ${params.customerMobile}  |  Generated: ${formatDateReadable(new Date().toISOString())}`, 40, y + 15);

  y += 38;
  doc.setFillColor(248, 250, 252);
  doc.rect(40, y, 515, 48, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total Credit: ${formatPdfCurrency(params.totalCreditPaise)}`, 55, y + 20);
  doc.text(`Total Paid: ${formatPdfCurrency(params.totalPaidPaise)}`, 225, y + 20);
  doc.setTextColor(params.outstandingPaise > 0 ? 220 : 22, params.outstandingPaise > 0 ? 38 : 163, params.outstandingPaise > 0 ? 38 : 74);
  doc.text(`Outstanding: ${formatPdfCurrency(params.outstandingPaise)}`, 395, y + 20);
  doc.setTextColor(15, 23, 42);

  y += 70;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Credit Bills', 40, y);
  y += 16;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (params.bills.length === 0) {
    doc.text('No bills recorded.', 40, y);
    y += 18;
  } else {
    for (const bill of params.bills) {
      if (y > 750) {
        doc.addPage();
        y = 44;
      }
      const statusLabel = bill.isReversed ? 'REVERSED' : bill.paymentStatus.toUpperCase();
      doc.setFont('helvetica', 'bold');
      doc.text(
        `${bill.billNumber}  |  ${formatDateReadable(bill.billDateIso)}  |  Total: ${formatPdfCurrency(bill.totalAmountPaise)}  |  Bal: ${formatPdfCurrency(bill.outstandingPaise)}  [${statusLabel}]`,
        40,
        y
      );
      y += 13;
      doc.setFont('helvetica', 'normal');
      for (const item of bill.items) {
        if (y > 760) {
          doc.addPage();
          y = 44;
        }
        doc.text(`  • ${item.name} (${item.quantity} ${item.unit}) — ${formatPdfCurrency(item.totalPricePaise)}`, 48, y);
        y += 12;
      }
      y += 6;
    }
  }

  y += 12;
  if (y > 720) {
    doc.addPage();
    y = 44;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Payments Received', 40, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  if (params.payments.length === 0) {
    doc.text('No payments recorded.', 40, y);
  } else {
    for (const pay of params.payments) {
      if (y > 760) {
        doc.addPage();
        y = 44;
      }
      const rev = pay.isReversed ? ' [REVERSED]' : '';
      const ref = pay.upiRef ? ` (Ref: ${pay.upiRef})` : '';
      doc.text(
        `${pay.paymentNumber}  |  ${formatDateReadable(pay.paymentDateIso)}  |  ${formatPdfCurrency(pay.amountPaise)}  |  ${pay.method.toUpperCase()}${ref}${rev}`,
        40,
        y
      );
      y += 14;
    }
  }

  const safeName = params.customerName.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`UdhaarBook_Statement_${safeName}.pdf`);
}

export function exportShopSummaryPDF(params: {
  shop: Shop;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  const validBills = params.bills.filter((b) => !b.isReversed);
  const validPayments = params.payments.filter((p) => !p.isReversed);
  const totalCredit = validBills.reduce((s, b) => s + b.totalAmountPaise, 0);
  const totalPaid = validPayments.reduce((s, p) => s + p.amountPaise, 0);
  const totalOutstanding = validBills.reduce((s, b) => s + b.outstandingPaise, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(22, 163, 74);
  doc.text(`${params.shop.name} — Udhaar Financial Report`, 40, y);

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(`Generated: ${formatDateReadable(new Date().toISOString())}  |  Customers: ${params.customers.length}  |  Bills: ${validBills.length}`, 40, y);

  y += 26;
  doc.setFillColor(248, 250, 252);
  doc.rect(40, y, 515, 46, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Credit: ${formatPdfCurrency(totalCredit)}`, 55, y + 27);
  doc.text(`Total Collected: ${formatPdfCurrency(totalPaid)}`, 220, y + 27);
  doc.text(`Outstanding: ${formatPdfCurrency(totalOutstanding)}`, 400, y + 27);

  y += 72;
  doc.setFontSize(12);
  doc.text('Customer Balances', 40, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  for (const cust of params.customers) {
    if (y > 760) {
      doc.addPage();
      y = 44;
    }
    const custBills = validBills.filter((b) => b.customerId === cust.id);
    const custOut = custBills.reduce((s, b) => s + b.outstandingPaise, 0);
    doc.text(
      `${cust.customerCode}  |  ${cust.fullName}  |  ${cust.mobile}  |  Bills: ${custBills.length}  |  Outstanding: ${formatPdfCurrency(custOut)}`,
      40,
      y
    );
    y += 15;
  }

  const safeShop = params.shop.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`UdhaarBook_Report_${safeShop}.pdf`);
}

export function exportShopWorkbookExcel(params: {
  shop: Shop;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
}) {
  const wb = XLSX.utils.book_new();

  const customerRows = params.customers.map((c) => {
    const custBills = params.bills.filter((b) => b.customerId === c.id && !b.isReversed);
    const custPays = params.payments.filter((p) => p.customerId === c.id && !p.isReversed);
    const credit = custBills.reduce((s, b) => s + b.totalAmountPaise, 0);
    const paid = custPays.reduce((s, p) => s + p.amountPaise, 0);
    const outstanding = custBills.reduce((s, b) => s + b.outstandingPaise, 0);
    return {
      CustomerCode: c.customerCode,
      FullName: c.fullName,
      Mobile: c.mobile,
      WhatsApp: c.whatsappNumber,
      Email: c.email || '',
      Address: c.address || '',
      TotalCreditINR: paiseToRupees(credit),
      TotalPaidINR: paiseToRupees(paid),
      OutstandingINR: paiseToRupees(outstanding),
    };
  });

  const billRows = params.bills.map((b) => ({
    BillNumber: b.billNumber,
    Date: b.billDateIso,
    Customer: b.customerName,
    Items: b.items.map((i) => `${i.name} (${i.quantity} ${i.unit} @ ${formatPlainINR(i.unitPricePaise)})`).join('; '),
    SubtotalINR: paiseToRupees(b.subtotalPaise),
    DiscountINR: paiseToRupees(b.discountPaise),
    TotalINR: paiseToRupees(b.totalAmountPaise),
    PaidINR: paiseToRupees(b.paidAmountPaise),
    OutstandingINR: paiseToRupees(b.outstandingPaise),
    Status: b.isReversed ? 'REVERSED' : b.paymentStatus.toUpperCase(),
  }));

  const paymentRows = params.payments.map((p) => ({
    PaymentNumber: p.paymentNumber,
    Date: p.paymentDateIso,
    Customer: p.customerName,
    AmountINR: paiseToRupees(p.amountPaise),
    Method: p.method.toUpperCase(),
    UpiReference: p.upiRef || '',
    AllocatedBills: p.allocations.map((a) => `${a.billNumber}: ${formatPlainINR(a.allocatedPaise)}`).join('; '),
    Status: p.isReversed ? 'REVERSED' : 'VALID',
  }));

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(customerRows), 'Customers');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(billRows), 'Credit Bills');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(paymentRows), 'Payments');

  const safeShop = params.shop.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `UdhaarBook_${safeShop}_Ledger.xlsx`);
}

export function exportCustomerStatementExcel(params: {
  customerName: string;
  bills: Array<{
    billNumber: string;
    billDateIso: string;
    totalAmountPaise: number;
    paidAmountPaise: number;
    outstandingPaise: number;
    paymentStatus: string;
    isReversed: boolean;
  }>;
  payments: Array<{
    paymentNumber: string;
    paymentDateIso: string;
    amountPaise: number;
    method: string;
    upiRef?: string;
    isReversed: boolean;
  }>;
}) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      params.bills.map((b) => ({
        BillNumber: b.billNumber,
        Date: b.billDateIso,
        TotalINR: paiseToRupees(b.totalAmountPaise),
        PaidINR: paiseToRupees(b.paidAmountPaise),
        OutstandingINR: paiseToRupees(b.outstandingPaise),
        Status: b.isReversed ? 'REVERSED' : b.paymentStatus.toUpperCase(),
      }))
    ),
    'Bills'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      params.payments.map((p) => ({
        PaymentNumber: p.paymentNumber,
        Date: p.paymentDateIso,
        AmountINR: paiseToRupees(p.amountPaise),
        Method: p.method.toUpperCase(),
        Reference: p.upiRef || '',
        Status: p.isReversed ? 'REVERSED' : 'VALID',
      }))
    ),
    'Payments'
  );
  const safeName = params.customerName.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `UdhaarBook_${safeName}_Statement.xlsx`);
}
