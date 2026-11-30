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

// Invoice / bill PDFs use the premium layout in invoice-pdf.ts.
export { downloadInvoicePDF, type CompanyDetails, type InvoicePdfData } from "./invoice-pdf";
