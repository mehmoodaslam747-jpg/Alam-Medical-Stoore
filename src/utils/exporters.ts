import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getPakistanNowLabel, getPakistanToday } from './format';

export interface ExportColumn {
  header: string;
  key: string;
  width?: number;
  align?: 'left' | 'right' | 'center';
}

export interface ExportOptions {
  title: string;
  subtitle?: string;
  filename: string;
  columns: ExportColumn[];
  rows: Array<Record<string, string | number>>;
  summaryRows?: Array<{ label: string; value: string }>;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToCSV(opts: ExportOptions) {
  const escapeCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [];
  lines.push(`"ALAM MEDICAL STORE - ${opts.title}"`);
  if (opts.subtitle) lines.push(`"${opts.subtitle}"`);
  lines.push(`"Generated: ${getPakistanNowLabel()}"`);
  lines.push('');
  lines.push(opts.columns.map((c) => escapeCell(c.header)).join(','));
  for (const row of opts.rows) {
    lines.push(opts.columns.map((c) => escapeCell(row[c.key])).join(','));
  }
  if (opts.summaryRows && opts.summaryRows.length > 0) {
    lines.push('');
    for (const s of opts.summaryRows) {
      lines.push(`${escapeCell(s.label)},${escapeCell(s.value)}`);
    }
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `${opts.filename}_${getPakistanToday()}.csv`);
}

export async function exportToExcel(opts: ExportOptions) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ALAM MEDICAL STORE';
  workbook.created = new Date();
  const sheet = workbook.addWorksheet(opts.title.slice(0, 30) || 'Report');

  sheet.mergeCells(1, 1, 1, opts.columns.length);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `ALAM MEDICAL STORE — ${opts.title}`;
  titleCell.font = { bold: true, size: 14, color: { argb: 'FF065F46' } };
  titleCell.alignment = { horizontal: 'left', vertical: 'middle' };

  sheet.mergeCells(2, 1, 2, opts.columns.length);
  const subCell = sheet.getCell(2, 1);
  subCell.value = `${opts.subtitle ? opts.subtitle + ' | ' : ''}Generated: ${getPakistanNowLabel()} (PKR)`;
  subCell.font = { size: 10, color: { argb: 'FF475569' } };

  sheet.addRow([]);

  const headerRow = sheet.addRow(opts.columns.map((c) => c.header));
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF047857' },
    };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.alignment = { horizontal: 'left', vertical: 'middle' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FF065F46' } },
    };
  });

  opts.columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width || 18;
  });

  for (const row of opts.rows) {
    const r = sheet.addRow(opts.columns.map((c) => row[c.key] ?? ''));
    r.eachCell((cell, colNum) => {
      const col = opts.columns[colNum - 1];
      cell.alignment = { horizontal: col?.align || 'left', vertical: 'middle' };
      cell.font = { size: 10 };
    });
  }

  if (opts.summaryRows && opts.summaryRows.length > 0) {
    sheet.addRow([]);
    for (const s of opts.summaryRows) {
      const sr = sheet.addRow([s.label, s.value]);
      sr.getCell(1).font = { bold: true, size: 10 };
      sr.getCell(2).font = { bold: true, size: 10, color: { argb: 'FF047857' } };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${opts.filename}_${getPakistanToday()}.xlsx`);
}

export function exportToPDF(opts: ExportOptions) {
  const doc = new jsPDF({
    orientation: opts.columns.length > 6 ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('ALAM MEDICAL STORE', 14, 10);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${opts.title}${opts.subtitle ? ' — ' + opts.subtitle : ''}`, 14, 16.5);

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.text(`Generated: ${getPakistanNowLabel()} | Currency: PKR`, 14, 28);

  autoTable(doc, {
    startY: 32,
    head: [opts.columns.map((c) => c.header)],
    body: opts.rows.map((r) => opts.columns.map((c) => String(r[c.key] ?? ''))),
    theme: 'grid',
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [15, 23, 42],
    },
    columnStyles: opts.columns.reduce<Record<number, { halign: 'left' | 'right' | 'center' }>>((acc, col, idx) => {
      if (col.align) acc[idx] = { halign: col.align };
      return acc;
    }, {}),
    margin: { left: 14, right: 14 },
  });

  if (opts.summaryRows && opts.summaryRows.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 40;
    let y = finalY + 8;
    if (y > doc.internal.pageSize.getHeight() - 30) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    for (const s of opts.summaryRows) {
      doc.text(`${s.label}: ${s.value}`, 14, y);
      y += 6;
    }
  }

  doc.save(`${opts.filename}_${getPakistanToday()}.pdf`);
}
