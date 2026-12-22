import { jsPDF } from 'jspdf';
import { triggerDownload } from '@/lib/api';
import { formatDate, formatMinutes, formatNumber, nowStamp } from './exportHelpers';
import type { StatsOverview, StatsReport } from './types';
import { longDayLabel, modeLabel } from './shared';

export interface ExportContext {
  rangeLabel: string;
  filterLabel: string;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[";\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function csvLine(values: unknown[]): string {
  return values.map(csvCell).join(';');
}

export function exportOverviewCsv(data: StatsOverview, ctx: ExportContext): void {
  const lines: string[] = [];
  lines.push(csvLine(['FocusFlow – Lernstatistik']));
  lines.push(csvLine(['Zeitraum', `${data.range.from} bis ${data.range.to}`, ctx.rangeLabel]));
  lines.push(csvLine(['Filter', ctx.filterLabel || 'Keine']));
  lines.push(csvLine(['Exportiert am', new Date().toLocaleString('de-DE')]));
  lines.push('');
  lines.push(csvLine(['Kennzahlen']));
  lines.push(csvLine(['Kennzahl', 'Wert', 'Einheit']));
  lines.push(csvLine(['Lernzeit', data.metrics.focusMinutes, 'Minuten']));
  lines.push(csvLine(['Lernsitzungen', data.metrics.sessionCount, 'Anzahl']));
  lines.push(csvLine(['Durchschnittliche Sitzungsdauer', data.metrics.avgSessionMinutes, 'Minuten']));
  lines.push(csvLine(['Längste Sitzung', data.metrics.longestSessionMinutes, 'Minuten']));
  lines.push(csvLine(['Durchschnitt pro Kalendertag', data.metrics.avgDailyMinutes, 'Minuten']));
  lines.push(csvLine(['Aktive Tage', data.metrics.activeDays, 'Tage']));
  lines.push(csvLine(['Erreichte Tagesziele', data.metrics.goalsReachedDays, 'Tage']));
  lines.push(csvLine(['Geplante Lernzeit', data.metrics.plannedMinutes, 'Minuten']));
  lines.push(csvLine(['Pausenzeit', Math.round(data.metrics.totalBreakSeconds / 60), 'Minuten']));
  lines.push(csvLine(['Ablenkungen', data.metrics.distractions, 'Anzahl']));
  lines.push(csvLine(['Abgebrochene Sitzungen', data.metrics.cancelledSessions, 'Anzahl']));
  lines.push(csvLine(['Durchschnittliche Konzentration', data.metrics.concentrationAvg ?? '', '1-5']));
  lines.push('');
  lines.push(csvLine(['Tageswerte']));
  lines.push(csvLine(['Datum', 'Lernzeit_Minuten', 'Sitzungen', 'Geplant_Minuten', 'Konzentration']));
  for (const day of data.daily) {
    lines.push(csvLine([day.date, day.minutes, day.sessions, day.plannedMinutes, day.concentrationAvg ?? '']));
  }
  lines.push('');
  lines.push(csvLine(['Nach Studienfach']));
  lines.push(csvLine(['Fach', 'Lernzeit_Minuten', 'Sitzungen', 'Konzentration']));
  for (const mod of data.byModule) {
    lines.push(csvLine([mod.name, mod.minutes, mod.sessions, mod.concentrationAvg ?? '']));
  }
  lines.push('');
  lines.push(csvLine(['Nach Lernmethode']));
  lines.push(csvLine(['Methode', 'Lernzeit_Minuten', 'Sitzungen']));
  for (const method of data.byMethod) {
    lines.push(csvLine([method.method, method.minutes, method.sessions]));
  }
  lines.push('');
  lines.push(csvLine(['Nach Timer-Modus']));
  lines.push(csvLine(['Modus', 'Lernzeit_Minuten', 'Sitzungen']));
  for (const mode of data.byMode) {
    lines.push(csvLine([modeLabel(mode.mode), mode.minutes, mode.sessions]));
  }

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `focusflow-statistik_${data.range.from}_${data.range.to}.csv`);
}

export function exportOverviewJson(data: StatsOverview, ctx: ExportContext): void {
  const payload = {
    app: 'FocusFlow',
    exportedAt: new Date().toISOString(),
    rangeLabel: ctx.rangeLabel,
    filterLabel: ctx.filterLabel,
    overview: data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  triggerDownload(blob, `focusflow-statistik_${data.range.from}_${data.range.to}.json`);
}

/* -------------------------------------------------------------------------- */
/* PDF                                                                        */
/* -------------------------------------------------------------------------- */

const PDF_MARGIN = 15;
const PDF_WIDTH = 210;

interface PdfColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

function pdfHeader(doc: jsPDF, title: string, subtitle: string, ctx: ExportContext): number {
  doc.setFillColor(17, 20, 28);
  doc.rect(0, 0, PDF_WIDTH, 36, 'F');
  doc.setTextColor(129, 140, 248);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('FOCUSFLOW', PDF_MARGIN, 12);
  doc.setTextColor(248, 250, 252);
  doc.setFontSize(18);
  doc.text(title, PDF_MARGIN, 21);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(subtitle, PDF_MARGIN, 28);
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8);
  doc.text(`Zeitraum: ${ctx.rangeLabel}`, PDF_MARGIN, 44);
  doc.text(`Filter: ${ctx.filterLabel || 'Keine'}`, PDF_MARGIN, 49);
  doc.text(`Exportiert: ${new Date().toLocaleString('de-DE')}`, PDF_WIDTH - PDF_MARGIN, 44, { align: 'right' });
  return 58;
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > 282) {
    doc.addPage();
    return 18;
  }
  return y;
}

function pdfSectionTitle(doc: jsPDF, y: number, title: string): number {
  const nextY = ensureSpace(doc, y, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(title, PDF_MARGIN, nextY);
  doc.setDrawColor(129, 140, 248);
  doc.setLineWidth(0.6);
  doc.line(PDF_MARGIN, nextY + 2, PDF_MARGIN + 24, nextY + 2);
  doc.setLineWidth(0.2);
  doc.setDrawColor(226, 232, 240);
  doc.line(PDF_MARGIN + 24, nextY + 2, PDF_WIDTH - PDF_MARGIN, nextY + 2);
  return nextY + 8;
}

function pdfTable(doc: jsPDF, y: number, columns: PdfColumn[], rows: string[][]): number {
  const totalWidth = columns.reduce((sum, c) => sum + c.width, 0);
  const rowHeight = 6.5;
  let cursorY = ensureSpace(doc, y, rowHeight * 2 + 2);
  const drawHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(PDF_MARGIN, cursorY - 4.5, totalWidth, rowHeight, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    let x = PDF_MARGIN;
    for (const col of columns) {
      if (col.align === 'right') doc.text(col.header, x + col.width - 1.5, cursorY, { align: 'right' });
      else doc.text(col.header, x + 1.5, cursorY);
      x += col.width;
    }
    cursorY += rowHeight;
  };
  drawHeader();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  let rowIndex = 0;
  for (const row of rows) {
    if (cursorY > 278) {
      doc.addPage();
      cursorY = 18;
      drawHeader();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
    }
    if (rowIndex % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(PDF_MARGIN, cursorY - 4.5, totalWidth, rowHeight, 'F');
    }
    let x = PDF_MARGIN;
    doc.setTextColor(30, 41, 59);
    columns.forEach((col, index) => {
      const raw = row[index] ?? '';
      const text = String(raw);
      const maxChars = Math.max(4, Math.floor(col.width / 1.75));
      const clipped = text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
      if (col.align === 'right') doc.text(clipped, x + col.width - 1.5, cursorY, { align: 'right' });
      else doc.text(clipped, x + 1.5, cursorY);
      x += col.width;
    });
    cursorY += rowHeight;
    rowIndex += 1;
  }
  return cursorY + 5;
}

function pdfKpiGrid(doc: jsPDF, y: number, items: { label: string; value: string; hint?: string }[]): number {
  const gap = 4;
  const colWidth = (PDF_WIDTH - PDF_MARGIN * 2 - gap * 2) / 3;
  const boxHeight = 20;
  let cursorY = y;
  for (let i = 0; i < items.length; i += 3) {
    cursorY = ensureSpace(doc, cursorY, boxHeight + gap);
    const slice = items.slice(i, i + 3);
    slice.forEach((item, idx) => {
      const x = PDF_MARGIN + idx * (colWidth + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, cursorY, colWidth, boxHeight, 2.5, 2.5, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(item.label, x + 3, cursorY + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(item.value, x + 3, cursorY + 12.5);
      if (item.hint) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(item.hint, x + 3, cursorY + 17);
      }
    });
    cursorY += boxHeight + gap;
  }
  return cursorY + 2;
}

export function exportOverviewPdf(data: StatsOverview, ctx: ExportContext): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const m = data.metrics;
  let y = pdfHeader(doc, 'Lernstatistik', 'Persönliche Auswertung deiner Lernzeit', ctx);

  y = pdfSectionTitle(doc, y, 'Kennzahlen');
  y = pdfKpiGrid(doc, y, [
    { label: 'Lernzeit', value: formatMinutes(m.focusMinutes), hint: `${m.sessionCount} Sitzungen` },
    { label: 'Ø pro Kalendertag', value: formatMinutes(m.avgDailyMinutes), hint: `${m.activeDays} aktive Tage` },
    { label: 'Ø Sitzungsdauer', value: formatMinutes(m.avgSessionMinutes), hint: `Längste: ${formatMinutes(m.longestSessionMinutes)}` },
    { label: 'Tagesziele erreicht', value: `${m.goalsReachedDays} / ${data.range.days}`, hint: `${formatNumber(m.goalRatePercent, 1)} % der Tage` },
    { label: 'Geplant vs. gelernt', value: `${formatMinutes(m.plannedMinutes)} / ${formatMinutes(m.focusMinutes)}`, hint: 'Kalenderblöcke vs. Fokuszeit' },
    { label: 'Ø Konzentration', value: m.concentrationAvg !== null ? `${formatNumber(m.concentrationAvg, 1)} / 5` : '–', hint: `${m.ratedSessions} Bewertungen` },
    { label: 'Lern-Streak', value: `${data.totals.currentStreak} Tage`, hint: `Längster: ${data.totals.longestStreak} Tage` },
    { label: 'Pausenzeit', value: formatMinutes(Math.round(m.totalBreakSeconds / 60)), hint: `${m.cancelledSessions} abgebrochene Sitzungen` },
    { label: 'Ablenkungen', value: String(m.distractions), hint: 'während der Sitzungen markiert' },
  ]);

  y = pdfSectionTitle(doc, y, 'Lernzeit nach Studienfach');
  const moduleRows = data.byModule.slice(0, 25).map((mod) => [
    mod.name,
    formatMinutes(mod.minutes),
    formatNumber(mod.minutes / 60, 1),
    String(mod.sessions),
    mod.concentrationAvg !== null ? `${formatNumber(mod.concentrationAvg, 1)} / 5` : '–',
  ]);
  if (moduleRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Keine Lernzeit im ausgewählten Zeitraum.', PDF_MARGIN, y);
    y += 8;
  } else {
    y = pdfTable(
      doc,
      y,
      [
        { header: 'Studienfach', width: 70 },
        { header: 'Lernzeit', width: 34, align: 'right' },
        { header: 'Stunden', width: 22, align: 'right' },
        { header: 'Sitzungen', width: 24, align: 'right' },
        { header: 'Ø Konzentration', width: 30, align: 'right' },
      ],
      moduleRows,
    );
    if (data.byModule.length > 25) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`… und ${data.byModule.length - 25} weitere Fächer (siehe CSV-Export).`, PDF_MARGIN, y);
      y += 6;
    }
  }

  y = pdfSectionTitle(doc, y, 'Lernmethoden und Timer-Modi');
  const methodRows = data.byMethod.map((item) => [item.method, formatMinutes(item.minutes), String(item.sessions)]);
  if (methodRows.length > 0) {
    y = pdfTable(
      doc,
      y,
      [
        { header: 'Lernmethode', width: 95 },
        { header: 'Lernzeit', width: 45, align: 'right' },
        { header: 'Sitzungen', width: 40, align: 'right' },
      ],
      methodRows.slice(0, 20),
    );
  }
  const modeRows = data.byMode.map((item) => [modeLabel(item.mode), formatMinutes(item.minutes), String(item.sessions)]);
  if (modeRows.length > 0) {
    y = pdfTable(
      doc,
      y,
      [
        { header: 'Timer-Modus', width: 95 },
        { header: 'Lernzeit', width: 45, align: 'right' },
        { header: 'Sitzungen', width: 40, align: 'right' },
      ],
      modeRows,
    );
  }

  y = pdfSectionTitle(doc, y, 'Tageswerte');
  const dailyRows = data.daily
    .filter((d) => d.minutes > 0 || d.plannedMinutes > 0)
    .slice(-40)
    .reverse()
    .map((d) => [
      longDayLabel(d.date),
      formatMinutes(d.minutes),
      String(d.sessions),
      formatMinutes(d.plannedMinutes),
      d.concentrationAvg !== null ? `${formatNumber(d.concentrationAvg, 1)} / 5` : '–',
    ]);
  if (dailyRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Keine Tageswerte im ausgewählten Zeitraum.', PDF_MARGIN, y);
  } else {
    pdfTable(
      doc,
      y,
      [
        { header: 'Datum', width: 72 },
        { header: 'Gelernt', width: 30, align: 'right' },
        { header: 'Sitzungen', width: 22, align: 'right' },
        { header: 'Geplant', width: 28, align: 'right' },
        { header: 'Konzentration', width: 28, align: 'right' },
      ],
      dailyRows,
    );
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('FocusFlow – lokal erstellt, keine Cloud-Übertragung', PDF_MARGIN, 291);
    doc.text(`Seite ${page} von ${pageCount}`, PDF_WIDTH - PDF_MARGIN, 291, { align: 'right' });
  }

  doc.save(`focusflow-statistik_${data.range.from}_${data.range.to}.pdf`);
}

export function exportReportPdf(report: StatsReport): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const ctx: ExportContext = {
    rangeLabel: `${formatDate(report.from)} – ${formatDate(report.to)}`,
    filterLabel: 'Alle Fächer',
  };
  const m = report.metrics;
  let y = pdfHeader(doc, report.title, 'Automatisch erstellter Lernbericht', ctx);

  y = pdfSectionTitle(doc, y, 'Überblick');
  const change = (current: number, prev: number) => (prev > 0 ? `${current >= prev ? '+' : ''}${formatNumber(((current - prev) / prev) * 100, 1)} %` : current > 0 ? 'neu' : '0 %');
  y = pdfKpiGrid(doc, y, [
    { label: 'Lernzeit', value: formatMinutes(m.focusMinutes), hint: `Vorperiode: ${formatMinutes(report.previous.focusMinutes)} (${change(m.focusMinutes, report.previous.focusMinutes)})` },
    { label: 'Lernsitzungen', value: String(m.sessionCount), hint: `Vorperiode: ${report.previous.sessionCount} (${change(m.sessionCount, report.previous.sessionCount)})` },
    { label: 'Aktive Tage', value: String(m.activeDays), hint: `Vorperiode: ${report.previous.activeDays}` },
    { label: 'Ø pro Tag', value: formatMinutes(m.avgDailyMinutes), hint: `${m.goalsReachedDays} Tage mit Tagesziel` },
    { label: 'Ø Konzentration', value: m.concentrationAvg !== null ? `${formatNumber(m.concentrationAvg, 1)} / 5` : '–', hint: `${m.ratedSessions} Bewertungen` },
    { label: 'Geplant vs. gelernt', value: `${formatMinutes(m.plannedMinutes)} / ${formatMinutes(m.focusMinutes)}`, hint: 'Kalender vs. Fokuszeit' },
  ]);

  y = pdfSectionTitle(doc, y, 'Fachverteilung');
  const modRows = report.byModule.map((mod) => [
    mod.name,
    formatMinutes(mod.minutes),
    String(mod.sessions),
    mod.concentrationAvg !== null ? `${formatNumber(mod.concentrationAvg, 1)} / 5` : '–',
  ]);
  if (modRows.length > 0) {
    y = pdfTable(
      doc,
      y,
      [
        { header: 'Studienfach', width: 80 },
        { header: 'Lernzeit', width: 38, align: 'right' },
        { header: 'Sitzungen', width: 28, align: 'right' },
        { header: 'Ø Konzentration', width: 34, align: 'right' },
      ],
      modRows,
    );
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Keine Lernzeit im Berichtszeitraum.', PDF_MARGIN, y);
    y += 8;
  }

  y = pdfSectionTitle(doc, y, 'Erkenntnisse');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const insight of report.insights) {
    y = ensureSpace(doc, y, 16);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(insight.title, PDF_MARGIN, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(insight.text, PDF_WIDTH - PDF_MARGIN * 2);
    doc.text(lines, PDF_MARGIN, y);
    y += lines.length * 4.2 + 1;
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 145);
    const basisLines = doc.splitTextToSize(`Datenbasis: ${insight.basis}`, PDF_WIDTH - PDF_MARGIN * 2);
    doc.text(basisLines, PDF_MARGIN, y);
    y += basisLines.length * 3.5 + 5;
    doc.setFontSize(9);
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`FocusFlow – ${report.title} · erstellt ${nowStamp()}`, PDF_MARGIN, 291);
    doc.text(`Seite ${page} von ${pageCount}`, PDF_WIDTH - PDF_MARGIN, 291, { align: 'right' });
  }

  doc.save(`focusflow-${report.type === 'weekly' ? 'wochenbericht' : 'monatsbericht'}_${report.from}.pdf`);
}
