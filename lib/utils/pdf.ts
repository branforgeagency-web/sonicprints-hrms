import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function downloadPayslipPDF(payroll: {
  month: number;
  year: number;
  baseSalary: number;
  allowances: number;
  bonus: number;
  deductions: number;
  taxAmount: number;
  netSalary: number;
  workingDays: number;
  presentDays: number;
  status: string;
  employee?: {
    name?: string;
    employeeCode?: string;
    department?: string;
    designation?: string;
    email?: string;
  };
}) {
  const doc = new jsPDF();
  const monthName = new Date(payroll.year, payroll.month - 1).toLocaleString("en-IN", {
    month: "long",
  });

  doc.setFontSize(18);
  doc.setTextColor(13, 31, 20);
  doc.text("SONIC PRINTS", 14, 20);
  doc.setFontSize(11);
  doc.setTextColor(184, 90, 20);
  doc.text(`Salary Payslip — ${monthName} ${payroll.year}`, 14, 28);

  doc.setTextColor(20);
  doc.setFontSize(10);
  doc.text(`Employee: ${payroll.employee?.name ?? "—"}`, 14, 42);
  doc.text(`Employee Code: ${payroll.employee?.employeeCode ?? "—"}`, 14, 48);
  doc.text(`Department: ${payroll.employee?.department ?? "—"}`, 14, 54);
  doc.text(`Designation: ${payroll.employee?.designation ?? "—"}`, 110, 42);
  doc.text(`Attendance: ${payroll.presentDays} / ${payroll.workingDays} days`, 110, 48);
  doc.text(`Status: ${payroll.status.toUpperCase()}`, 110, 54);

  autoTable(doc, {
    startY: 64,
    headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
    head: [["Component", "Type", "Amount (INR)"]],
    body: [
      ["Base Salary", "Earnings", payroll.baseSalary.toFixed(2)],
      ["Allowances", "Earnings", payroll.allowances.toFixed(2)],
      ["Bonus", "Earnings", payroll.bonus.toFixed(2)],
      ["Tax Deduction", "Deduction", `-${payroll.taxAmount.toFixed(2)}`],
      ["Other Deductions (incl. Loss of Pay)", "Deduction", `-${payroll.deductions.toFixed(2)}`],
      ["Net Salary Payable", "Total", payroll.netSalary.toFixed(2)],
    ],
  });

  const code = payroll.employee?.employeeCode || "EMP";
  doc.save(`Payslip-${code}-${payroll.month}-${payroll.year}.pdf`);
}

export function downloadInvoicePDF(invoice: {
  invoiceNumber: string;
  invoiceType?: "with-gst" | "without-gst";
  issueDate: string;
  dueDate: string;
  status: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  notes?: string;
  client?: {
    name?: string;
    company?: string;
    email?: string;
    address?: string;
    gstNumber?: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
}) {
  const doc = new jsPDF();
  const isNonGst = invoice.invoiceType === "without-gst";

  doc.setFontSize(20);
  doc.setTextColor(13, 31, 20);
  doc.text("SONIC PRINTS", 14, 20);
  doc.setFontSize(11);
  doc.setTextColor(184, 90, 20);
  doc.text(
    isNonGst
      ? `Bill / Estimate #${invoice.invoiceNumber} (Without GST)`
      : `Tax Invoice #${invoice.invoiceNumber}`,
    14,
    28
  );

  doc.setTextColor(20);
  doc.setFontSize(10);
  doc.text("Billed To:", 14, 40);
  doc.text(invoice.client?.company || invoice.client?.name || "—", 14, 46);
  if (invoice.client?.address) doc.text(invoice.client.address, 14, 52);
  if (!isNonGst && invoice.client?.gstNumber) {
    doc.text(`GSTIN: ${invoice.client.gstNumber}`, 14, 58);
  }

  doc.text(`Issue Date: ${new Date(invoice.issueDate).toLocaleDateString("en-IN")}`, 130, 40);
  doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString("en-IN")}`, 130, 46);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 130, 52);

  autoTable(doc, {
    startY: 68,
    headStyles: { fillColor: [13, 31, 20], textColor: [255, 255, 255] },
    head: [["Description", "Qty", "Unit Price", "Total"]],
    body: invoice.items.map((item) => [
      item.description,
      String(item.quantity),
      item.unitPrice.toFixed(2),
      item.total.toFixed(2),
    ]),
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 120;

  doc.text(`Subtotal: INR ${invoice.subtotal.toFixed(2)}`, 130, finalY + 12);
  if (!isNonGst) {
    doc.text(`GST (${invoice.taxRate}%): INR ${invoice.taxAmount.toFixed(2)}`, 130, finalY + 18);
  }
  doc.setFontSize(12);
  doc.setTextColor(184, 90, 20);
  doc.text(
    `Total: INR ${invoice.totalAmount.toFixed(2)}`,
    130,
    isNonGst ? finalY + 20 : finalY + 26
  );

  if (invoice.notes) {
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Notes: ${invoice.notes}`, 14, finalY + 38);
  }

  doc.save(`Invoice-${invoice.invoiceNumber}.pdf`);
}
