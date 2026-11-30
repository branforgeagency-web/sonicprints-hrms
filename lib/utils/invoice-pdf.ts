import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/**
 * Premium invoice / bill PDF.
 * Fonts (Lora for headings, Poppins for text and the ₹ sign) and the logo are loaded from /public
 * only when a PDF is generated. If they fail to load, the PDF still works with built-in fonts.
 */

export interface InvoicePdfData {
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
  items: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
}

export interface CompanyDetails {
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  gstNumber?: string;
}

// Brand colours (from the Sonic Prints logo)
const GREEN: [number, number, number] = [13, 31, 20];
const COPPER: [number, number, number] = [184, 90, 20];
const INK: [number, number, number] = [38, 44, 40];
const MUTED: [number, number, number] = [110, 118, 112];
const HAIR: [number, number, number] = [228, 222, 210];
const CREAM: [number, number, number] = [249, 246, 240];

const FONT_FILES = {
  "Poppins-Light": "/fonts/Poppins-Light.ttf",
  "Poppins-Regular": "/fonts/Poppins-Regular.ttf",
  "Poppins-Medium": "/fonts/Poppins-Medium.ttf",
  "Poppins-Bold": "/fonts/Poppins-Bold.ttf",
  "Lora-Medium": "/fonts/Lora-Medium.ttf",
  "Lora-SemiBold": "/fonts/Lora-SemiBold.ttf",
  "Lora-Italic": "/fonts/Lora-Italic.ttf",
} as const;
type FontName = keyof typeof FONT_FILES;

interface Assets {
  fonts: Record<FontName, string> | null;
  logo: { data: string; w: number; h: number } | null;
}

let assetsPromise: Promise<Assets> | null = null;

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

async function loadAssets(): Promise<Assets> {
  const fontsP = (async () => {
    try {
      const entries = await Promise.all(
        (Object.keys(FONT_FILES) as FontName[]).map(async (name) => {
          const res = await fetch(FONT_FILES[name]);
          if (!res.ok) throw new Error(name);
          return [name, toBase64(await res.arrayBuffer())] as const;
        })
      );
      return Object.fromEntries(entries) as Record<FontName, string>;
    } catch {
      return null;
    }
  })();
  const logoP = (async () => {
    try {
      const res = await fetch("/images/invoice-logo.png");
      if (!res.ok) return null;
      const blob = await res.blob();
      const data = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      const size = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = reject;
        img.src = data;
      });
      return { data, ...size };
    } catch {
      return null;
    }
  })();
  const [fonts, logo] = await Promise.all([fontsP, logoP]);
  return { fonts, logo };
}

function getAssets() {
  assetsPromise ??= loadAssets().then((a) => {
    if (!a.fonts) assetsPromise = null; // retry next time
    return a;
  });
  return assetsPromise;
}

// ---------------------------------------------------------------------------
// Amount in words (Indian numbering: thousand, lakh, crore)
// ---------------------------------------------------------------------------
const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function threeDigits(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? twoDigits(r) : ""].filter(Boolean).join(" ");
}
export function amountInWords(amount: number) {
  const rupees = Math.floor(Math.abs(amount));
  const paise = Math.round((Math.abs(amount) - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push(`${crore > 99 ? threeDigits(crore) : twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  const words = parts.length ? parts.join(" ") : "Zero";
  return `Rupees ${words}${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}

// ---------------------------------------------------------------------------

function fmtDate(value: string) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export async function downloadInvoicePDF(invoice: InvoicePdfData, company: CompanyDetails = {}) {
  const { fonts, logo } = await getAssets();
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16; // side margin
  const R = W - M; // right edge
  const isNonGst = invoice.invoiceType === "without-gst";

  // Fonts: brand fonts when available, built-in fallbacks otherwise.
  if (fonts) {
    for (const [name, data] of Object.entries(fonts)) {
      doc.addFileToVFS(`${name}.ttf`, data);
      doc.addFont(`${name}.ttf`, name, "normal");
    }
  }
  const F = (name: FontName) => {
    if (fonts) return doc.setFont(name, "normal");
    const serif = name.startsWith("Lora");
    const style = name.includes("Bold") || name.includes("SemiBold") || name.includes("Medium") ? "bold" : name.includes("Italic") ? "italic" : "normal";
    return doc.setFont(serif ? "times" : "helvetica", style);
  };
  const money = (n: number) =>
    `${fonts ? "₹" : "Rs."} ${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
  const color = (c: [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const spaced = (text: string, x: number, y: number, space: number, align: "left" | "right" = "left") => {
    doc.setCharSpace(space);
    const width = doc.getTextWidth(text) + space * (text.length - 1);
    doc.text(text, align === "right" ? x - width : x, y);
    doc.setCharSpace(0);
    return width;
  };

  const companyName = company.companyName?.trim() || "Sonic Prints";

  // ---- Top accent ----------------------------------------------------------
  doc.setFillColor(...GREEN);
  doc.rect(0, 0, W, 3.2, "F");
  doc.setFillColor(...COPPER);
  doc.rect(0, 3.2, W, 0.9, "F");

  // ---- Logo + company -------------------------------------------------------
  let y = 14;
  const logoH = 27;
  let textX = M;
  if (logo) {
    const logoW = (logo.w / logo.h) * logoH;
    doc.addImage(logo.data, "PNG", M, y, logoW, logoH);
    textX = M + logoW + 7;
  }
  F("Lora-SemiBold");
  doc.setFontSize(15);
  color(GREEN);
  doc.text(companyName, textX, y + 6);
  F("Poppins-Light");
  doc.setFontSize(8.2);
  color(MUTED);
  let cy = y + 11.5;
  const companyLines: string[] = [];
  // Keep the company block clear of the title on the right.
  const companyWidth = Math.min(62, R - 70 - textX);
  if (company.companyAddress) companyLines.push(...doc.splitTextToSize(company.companyAddress, companyWidth));
  const contact = [company.companyPhone, company.companyEmail].filter(Boolean).join("   ·   ");
  if (contact) companyLines.push(contact);
  for (const line of companyLines.slice(0, 4)) {
    doc.text(line, textX, cy);
    cy += 4;
  }
  if (!isNonGst && company.gstNumber) {
    F("Poppins-Medium");
    color(INK);
    doc.text(`GSTIN  ${company.gstNumber}`, textX, cy + 0.5);
  }

  // ---- Document title + meta (right) ---------------------------------------
  F("Lora-Medium");
  doc.setFontSize(24);
  color(GREEN);
  const title = isNonGst ? "BILL" : "TAX INVOICE";
  spaced(title, R, y + 8, 1.6, "right");
  F("Poppins-Medium");
  doc.setFontSize(7.5);
  color(COPPER);
  spaced(isNonGst ? "WITHOUT GST" : "ORIGINAL FOR RECIPIENT", R, y + 13.5, 0.8, "right");

  const meta: Array<[string, string]> = [
    [isNonGst ? "Bill No." : "Invoice No.", invoice.invoiceNumber],
    ["Issue Date", fmtDate(invoice.issueDate)],
    ["Due Date", fmtDate(invoice.dueDate)],
  ];
  let my = y + 21;
  for (const [label, value] of meta) {
    F("Poppins-Regular");
    doc.setFontSize(7.8);
    color(MUTED);
    doc.text(label, R - 62, my);
    F("Poppins-Medium");
    doc.setFontSize(9);
    color(INK);
    doc.text(value, R, my, { align: "right" });
    my += 5.2;
  }

  // ---- Divider --------------------------------------------------------------
  y = Math.max(y + logoH, cy, my) + 5;
  doc.setDrawColor(...COPPER);
  doc.setLineWidth(0.35);
  doc.line(M, y, R, y);
  doc.setDrawColor(...HAIR);
  doc.setLineWidth(0.2);
  doc.line(M, y + 1.1, R, y + 1.1);

  // ---- Billed to + amount due ----------------------------------------------
  y += 9;
  F("Poppins-Medium");
  doc.setFontSize(7.5);
  color(COPPER);
  spaced("BILLED TO", M, y, 1);
  F("Lora-SemiBold");
  doc.setFontSize(13);
  color(GREEN);
  const clientTitle = invoice.client?.company || invoice.client?.name || "—";
  doc.text(clientTitle, M, y + 7);
  F("Poppins-Light");
  doc.setFontSize(8.6);
  color(INK);
  let by = y + 12.5;
  const clientLines: string[] = [];
  if (invoice.client?.company && invoice.client?.name && invoice.client.name !== invoice.client.company) {
    clientLines.push(`Attn: ${invoice.client.name}`);
  }
  if (invoice.client?.address) clientLines.push(...doc.splitTextToSize(invoice.client.address, 95));
  if (invoice.client?.email) clientLines.push(invoice.client.email);
  for (const line of clientLines.slice(0, 5)) {
    doc.text(line, M, by);
    by += 4.4;
  }
  if (!isNonGst && invoice.client?.gstNumber) {
    F("Poppins-Medium");
    doc.text(`GSTIN  ${invoice.client.gstNumber}`, M, by + 0.5);
    by += 5;
  }

  // Amount due card (right)
  const cardW = 62;
  const cardX = R - cardW;
  doc.setFillColor(...CREAM);
  doc.setDrawColor(...HAIR);
  doc.roundedRect(cardX, y - 4, cardW, 25, 2, 2, "FD");
  const paid = invoice.status === "paid";
  F("Poppins-Medium");
  doc.setFontSize(7.2);
  color(MUTED);
  spaced(paid ? "AMOUNT PAID" : "AMOUNT DUE", cardX + 5, y + 2, 0.8);
  F("Poppins-Bold");
  doc.setFontSize(16);
  color(GREEN);
  doc.text(money(invoice.totalAmount), cardX + 5, y + 10.5);
  // status pill
  const statusText = invoice.status.toUpperCase();
  const pillColor: [number, number, number] =
    paid ? [22, 128, 61] : invoice.status === "overdue" ? [185, 28, 28] : invoice.status === "cancelled" ? MUTED : COPPER;
  F("Poppins-Medium");
  doc.setFontSize(6.8);
  doc.setCharSpace(0.6);
  const pillW = doc.getTextWidth(statusText) + 0.6 * (statusText.length - 1) + 6;
  doc.setCharSpace(0);
  doc.setFillColor(...pillColor);
  doc.roundedRect(cardX + 5, y + 13.5, pillW, 5, 2.5, 2.5, "F");
  doc.setTextColor(255, 255, 255);
  spaced(statusText, cardX + 8, y + 17, 0.6);

  // ---- Items table ------------------------------------------------------------
  const tableY = Math.max(by, y + 22) + 7;
  const bodyFont = fonts ? "Poppins-Regular" : "helvetica";
  const headFont = fonts ? "Poppins-Medium" : "helvetica";
  autoTable(doc, {
    startY: tableY,
    margin: { left: M, right: M, top: 14, bottom: 24 },
    theme: "plain",
    head: [["#", "DESCRIPTION", "QTY", "RATE", "AMOUNT"]],
    body: invoice.items.map((item, i) => [
      String(i + 1).padStart(2, "0"),
      item.description,
      new Intl.NumberFormat("en-IN").format(item.quantity),
      money(item.unitPrice),
      money(item.total),
    ]),
    styles: {
      font: bodyFont,
      fontSize: 9,
      textColor: INK,
      cellPadding: { top: 3.4, bottom: 3.4, left: 3, right: 3 },
      valign: "middle",
      overflow: "linebreak",
    },
    headStyles: {
      font: headFont,
      fontStyle: fonts ? "normal" : "bold",
      fontSize: 7.6,
      fillColor: GREEN,
      textColor: [255, 255, 255],
      cellPadding: { top: 3.6, bottom: 3.6, left: 3, right: 3 },
    },
    alternateRowStyles: { fillColor: CREAM },
    columnStyles: {
      0: { cellWidth: 11, textColor: MUTED },
      1: { cellWidth: "auto" },
      2: { cellWidth: 18, halign: "center" },
      3: { cellWidth: 32, halign: "right" },
      4: { cellWidth: 34, halign: "right", font: fonts ? "Poppins-Medium" : "helvetica" },
    },
    didParseCell: (data) => {
      if (data.section === "head" && data.column.index >= 2) {
        data.cell.styles.halign = data.column.index === 2 ? "center" : "right";
      }
    },
    didDrawCell: (data) => {
      if (data.section === "body") {
        doc.setDrawColor(...HAIR);
        doc.setLineWidth(0.15);
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
      }
    },
  });

  let ty = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? tableY + 20;
  ty += 8;
  if (ty > H - 95) {
    doc.addPage();
    ty = 20;
  }

  // ---- Totals (right) ---------------------------------------------------------
  const tX = R - 76;
  const row = (label: string, value: string) => {
    F("Poppins-Regular");
    doc.setFontSize(8.8);
    color(MUTED);
    doc.text(label, tX + 4, ty);
    F("Poppins-Medium");
    color(INK);
    doc.text(value, R - 4, ty, { align: "right" });
    ty += 6.2;
  };
  const totalsTop = ty;
  row("Subtotal", money(invoice.subtotal));
  if (!isNonGst) row(`GST @ ${invoice.taxRate}%`, money(invoice.taxAmount));
  ty += 1;
  doc.setFillColor(...GREEN);
  doc.rect(tX, ty - 4.8, 76, 11.5, "F");
  doc.setFillColor(...COPPER);
  doc.rect(tX, ty - 4.8, 1.4, 11.5, "F");
  F("Poppins-Medium");
  doc.setFontSize(8);
  doc.setTextColor(232, 205, 180);
  spaced("TOTAL", tX + 5, ty + 2.2, 1.2);
  F("Poppins-Bold");
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text(money(invoice.totalAmount), R - 4, ty + 2.4, { align: "right" });
  const totalsBottom = ty + 7;

  // ---- Amount in words + notes (left) ----------------------------------------
  let ly = totalsTop;
  F("Poppins-Medium");
  doc.setFontSize(7.2);
  color(COPPER);
  spaced("AMOUNT IN WORDS", M, ly, 1);
  F("Lora-Italic");
  doc.setFontSize(9.6);
  color(INK);
  const words = doc.splitTextToSize(amountInWords(invoice.totalAmount), tX - M - 8);
  doc.text(words, M, ly + 5.5);
  ly += 5.5 + words.length * 4.6 + 4;
  if (invoice.notes?.trim()) {
    F("Poppins-Medium");
    doc.setFontSize(7.2);
    color(COPPER);
    spaced("NOTES", M, ly, 1);
    F("Poppins-Light");
    doc.setFontSize(8.4);
    color(INK);
    const notes = doc.splitTextToSize(invoice.notes.trim(), tX - M - 8).slice(0, 8);
    doc.text(notes, M, ly + 5);
    ly += 5 + notes.length * 4;
  }

  // ---- Closing: thank-you + signature ----------------------------------------
  // Sits just above the footer; moves to a new page only if the content reaches it.
  const closingTop = H - 52;
  let sy = Math.max(Math.max(totalsBottom, ly) + 16, closingTop);
  if (sy > closingTop) {
    doc.addPage();
    sy = closingTop;
  }
  F("Lora-Italic");
  doc.setFontSize(13);
  color(COPPER);
  doc.text("Thank you for your business.", M, sy + 6);
  F("Poppins-Light");
  doc.setFontSize(7.8);
  color(MUTED);
  doc.text(
    isNonGst ? "This is a bill without GST." : "This is a computer-generated tax invoice.",
    M,
    sy + 11.5
  );

  F("Poppins-Medium");
  doc.setFontSize(8.2);
  color(INK);
  doc.text(`For ${companyName}`, R - 27, sy, { align: "center" });
  doc.setDrawColor(...HAIR);
  doc.setLineWidth(0.3);
  doc.line(R - 54, sy + 14, R, sy + 14);
  F("Poppins-Regular");
  doc.setFontSize(7.6);
  color(MUTED);
  doc.text("Authorised Signatory", R - 27, sy + 18.5, { align: "center" });

  // ---- Footer on every page ---------------------------------------------------
  const pages = doc.getNumberOfPages();
  const footer = [companyName, company.companyPhone, company.companyEmail].filter(Boolean).join("   ·   ");
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COPPER);
    doc.setLineWidth(0.3);
    doc.line(M, H - 14, R, H - 14);
    F("Poppins-Light");
    doc.setFontSize(7.4);
    color(MUTED);
    doc.text(footer, W / 2, H - 9, { align: "center" });
    if (pages > 1) doc.text(`Page ${p} of ${pages}`, R, H - 9, { align: "right" });
    doc.setFillColor(...GREEN);
    doc.rect(0, H - 2.5, W, 2.5, "F");
  }

  doc.save(`${isNonGst ? "Bill" : "Invoice"}-${invoice.invoiceNumber}.pdf`);
}
