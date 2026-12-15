import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { requireSection } from "@/lib/auth/require-section";
import { connectDB } from "@/lib/mongodb/connect";
import { Employee } from "@/models/Employee";
import { Payroll } from "@/models/Payroll";
import { Expense } from "@/models/Expense";
import { Invoice } from "@/models/Invoice";
import { NOT_NON_GST } from "@/lib/auth/non-gst";
import { Order } from "@/models/Order";
import { handleApiError } from "@/lib/utils/api-response";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "summary";
    const format = searchParams.get("format") || "json";
    // Reports section sees every report; Payroll section may also export payroll.
    await requireSection(type === "payroll" && format === "excel" ? ["reports", "payroll"] : "reports");
    await connectDB();

    if (format === "excel") {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Sonic Prints HRMS";
      workbook.created = new Date();

      if (type === "employees") {
        const sheet = workbook.addWorksheet("Employees");
        sheet.columns = [
          { header: "Code", key: "employeeCode", width: 14 },
          { header: "Name", key: "name", width: 24 },
          { header: "Email", key: "email", width: 28 },
          { header: "Department", key: "department", width: 18 },
          { header: "Designation", key: "designation", width: 20 },
          { header: "Role", key: "role", width: 12 },
          { header: "Status", key: "status", width: 14 },
          { header: "Base Salary", key: "baseSalary", width: 16 },
        ];
        const employees = await Employee.find().sort({ employeeCode: 1 }).lean();
        for (const e of employees) {
          sheet.addRow({
            employeeCode: e.employeeCode,
            name: e.name,
            email: e.email,
            department: e.department,
            designation: e.designation,
            role: e.role,
            status: e.status,
            baseSalary: e.baseSalary,
          });
        }
      } else if (type === "payroll") {
        const sheet = workbook.addWorksheet("Payroll");
        sheet.columns = [
          { header: "Employee", key: "employeeName", width: 24 },
          { header: "Code", key: "employeeCode", width: 14 },
          { header: "Month/Year", key: "period", width: 14 },
          { header: "Base Salary", key: "baseSalary", width: 14 },
          { header: "Allowances", key: "allowances", width: 14 },
          { header: "Bonus", key: "bonus", width: 12 },
          { header: "Tax", key: "taxAmount", width: 12 },
          { header: "Deductions", key: "deductions", width: 12 },
          { header: "Net Salary", key: "netSalary", width: 14 },
          { header: "Status", key: "status", width: 12 },
        ];
        const payrolls = await Payroll.find()
          .populate("employee", "name employeeCode")
          .sort({ year: -1, month: -1 })
          .lean();
        for (const p of payrolls) {
          const emp = p.employee as unknown as { name?: string; employeeCode?: string } | null;
          sheet.addRow({
            employeeName: emp?.name || "—",
            employeeCode: emp?.employeeCode || "—",
            period: `${p.month}/${p.year}`,
            baseSalary: p.baseSalary,
            allowances: p.allowances,
            bonus: p.bonus,
            taxAmount: p.taxAmount,
            deductions: p.deductions,
            netSalary: p.netSalary,
            status: p.status,
          });
        }
      } else if (type === "expenses") {
        const sheet = workbook.addWorksheet("Expenses");
        sheet.columns = [
          { header: "Title", key: "title", width: 26 },
          { header: "Category", key: "category", width: 16 },
          { header: "Amount", key: "amount", width: 14 },
          { header: "Date", key: "date", width: 16 },
          { header: "Submitted By", key: "submittedBy", width: 22 },
          { header: "Status", key: "status", width: 14 },
        ];
        const expenses = await Expense.find()
          .populate("submittedBy", "name")
          .sort({ date: -1 })
          .lean();
        for (const ex of expenses) {
          const sub = ex.submittedBy as unknown as { name?: string } | null;
          sheet.addRow({
            title: ex.title,
            category: ex.category,
            amount: ex.amount,
            date: new Date(ex.date).toISOString().slice(0, 10),
            submittedBy: sub?.name || "—",
            status: ex.status,
          });
        }
      } else {
        const sheet = workbook.addWorksheet("Invoices");
        sheet.columns = [
          { header: "Invoice #", key: "invoiceNumber", width: 18 },
          { header: "Client", key: "client", width: 24 },
          { header: "Subtotal", key: "subtotal", width: 14 },
          { header: "Tax", key: "taxAmount", width: 12 },
          { header: "Total", key: "totalAmount", width: 14 },
          { header: "Issue Date", key: "issueDate", width: 14 },
          { header: "Status", key: "status", width: 14 },
        ];
        // Without-GST bills are password-protected and are not included in reports.
        const invoices = await Invoice.find(NOT_NON_GST)
          .populate("client", "company name")
          .sort({ issueDate: -1 })
          .lean();
        for (const inv of invoices) {
          const cl = inv.client as unknown as { company?: string; name?: string } | null;
          sheet.addRow({
            invoiceNumber: inv.invoiceNumber,
            client: cl?.company || cl?.name || "—",
            subtotal: inv.subtotal,
            taxAmount: inv.taxAmount,
            totalAmount: inv.totalAmount,
            issueDate: new Date(inv.issueDate).toISOString().slice(0, 10),
            status: inv.status,
          });
        }
      }

      const buffer = await workbook.xlsx.writeBuffer();
      return new NextResponse(Buffer.from(buffer), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="sonicprints-${type}-report.xlsx"`,
        },
      });
    }

    const [
      employeeCount,
      payrollTotals,
      expenseTotals,
      invoiceTotals,
      orderTotals,
    ] = await Promise.all([
      Employee.countDocuments(),
      Payroll.aggregate([
        { $group: { _id: "$status", total: { $sum: "$netSalary" }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $group: { _id: "$category", total: { $sum: "$amount" }, count: { $sum: 1 } } },
      ]),
      Invoice.aggregate([
        { $match: NOT_NON_GST },
        { $group: { _id: "$status", total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        { $group: { _id: "$status", total: { $sum: "$totalAmount" }, count: { $sum: 1 } } },
      ]),
    ]);

    return NextResponse.json({
      employeeCount,
      payrollTotals,
      expenseTotals,
      invoiceTotals,
      orderTotals,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
