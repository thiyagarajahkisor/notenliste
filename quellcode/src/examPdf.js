// PDF-Übersicht einer Klassenarbeit für die Klassenleitung (echte PDF-Datei, A4 hoch)
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

const INK = [15, 23, 42];
const GREY = [100, 116, 139];
const LINE = [203, 213, 225];
const HEAD = [224, 242, 254];
const ORANGE = [194, 65, 12];

let logoCache = null;
async function logo() {
  if (logoCache !== null) return logoCache;
  try {
    const blob = await (await fetch('icons/logo.png')).blob();
    logoCache = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(blob); });
  } catch (e) { logoCache = ''; }
  return logoCache;
}

/* d = { kind, title, courseLine, dateLine, stand, wrote:[{name, grade, points}], missing:[names], total, avg, counts:[6],
         approval, maxPoints, keyRows:[{label, range}], remarks:[{label, text}] } */
export async function buildExamPdf(d) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16, CW = W - 2 * M;
  doc.setTextColor(...INK);

  // Kopf
  const img = await logo();
  let x0 = M;
  if (img) { try { doc.addImage(img, 'PNG', M, 12, 14, 14); x0 = M + 18; } catch (e) { /* ohne Logo */ } }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text(doc.splitTextToSize(`${d.kind}: ${d.title}`, CW - (x0 - M) - 28)[0], x0, 18);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GREY);
  doc.text(d.courseLine, x0, 23.5);
  doc.text(d.dateLine, x0, 27.5);
  doc.text(`Stand ${d.stand}`, W - M, 18, { align: 'right' });
  doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, 31, W - M, 31);

  // Kennzahlen
  let y = 36;
  const boxW = (CW - 4) / 2;
  [['Mitgeschrieben', `${d.wrote.length} von ${d.total}`], ['Klassendurchschnitt', d.avg]].forEach(([t, v], i) => {
    const bx = M + i * (boxW + 4);
    doc.setDrawColor(...LINE); doc.roundedRect(bx, y, boxW, 15, 2, 2);
    doc.setFontSize(8); doc.setTextColor(...GREY); doc.text(t.toUpperCase(), bx + 4, y + 5.5);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...INK); doc.text(v, bx + 4, y + 12);
    doc.setFont('helvetica', 'normal');
  });
  y += 22;

  const section = (t) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...INK); doc.text(t, M, y); doc.setFont('helvetica', 'normal'); y += 2; };
  const base = { theme: 'grid', margin: { left: M, right: M }, styles: { font: 'helvetica', fontSize: 9.5, textColor: INK, lineColor: LINE, lineWidth: 0.2, cellPadding: 1.8 }, headStyles: { fillColor: HEAD, textColor: INK, fontStyle: 'bold' } };

  // Notenspiegel
  section('Notenspiegel');
  const n = d.wrote.length;
  const pct = (k) => (n ? `${Math.round((k / n) * 100)} %` : '–');
  autoTable(doc, {
    ...base, startY: y,
    head: [['Note', '1\nsehr gut', '2\ngut', '3\nbefriedigend', '4\nausreichend', '5\nmangelhaft', '6\nungenügend']],
    body: [['Anzahl', ...d.counts.map(String)], ['Anteil', ...d.counts.map(pct)]],
    headStyles: { ...base.headStyles, halign: 'center', valign: 'middle' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold', cellWidth: 28 } },
    bodyStyles: { halign: 'center' },
    didParseCell: (c) => { if (c.section === 'head' && c.column.index === 0) c.cell.styles.halign = 'left'; if (c.section === 'body' && c.row.index === 0 && c.column.index > 0) { c.cell.styles.fontStyle = 'bold'; c.cell.styles.fontSize = 11; } },
  });
  y = doc.lastAutoTable.finalY + 4;
  if (d.approval) {
    doc.setFontSize(9); doc.setTextColor(...ORANGE);
    doc.text('Mehr als ein Drittel der Arbeiten ist mangelhaft oder ungenügend: Die Schulleitung muss der Wertung zustimmen.', M, y + 1);
    doc.setTextColor(...INK); y += 6;
  }
  y += 3;

  // Ergebnisse (bei vielen Schülern zweispaltig)
  section('Ergebnisse');
  const pts = d.maxPoints > 0;
  const headRow = pts ? ['Schüler', 'Punkte', 'Note'] : ['Schüler', 'Note'];
  const rowOf = (p) => (pts ? [p.name, p.points, p.grade] : [p.name, p.grade]);
  const half = Math.ceil(n / 2);
  const parts = n > 14 ? [d.wrote.slice(0, half), d.wrote.slice(half)] : [d.wrote];
  const colW = parts.length > 1 ? (CW - 6) / 2 : CW;
  const startY = y;
  let endY = y;
  parts.forEach((list, i) => {
    const noteCol = pts ? 2 : 1;
    autoTable(doc, {
      ...base, startY, head: [headRow], body: list.map(rowOf), tableWidth: colW,
      margin: { left: M + i * (colW + 6), right: M },
      columnStyles: { [noteCol]: { halign: 'center', fontStyle: 'bold', cellWidth: 16 }, ...(pts ? { 1: { halign: 'right', cellWidth: 18 } } : {}) },
      didParseCell: (c) => {
        if (c.section === 'head' && c.column.index > 0) c.cell.styles.halign = c.column.index === noteCol ? 'center' : 'right';
        if (c.section === 'body' && c.column.index === noteCol && list[c.row.index].bad) c.cell.styles.textColor = ORANGE;
      },
    });
    endY = Math.max(endY, doc.lastAutoTable.finalY);
  });
  y = endY + 5;
  const ensure = (h) => { if (y + h > 285) { doc.addPage(); y = 18; } };
  if (d.missing.length) {
    ensure(8);
    doc.setFontSize(9.5); doc.setFont('helvetica', 'bold'); doc.text(`Nicht mitgeschrieben (${d.missing.length}):`, M, y);
    const lw = doc.getTextWidth(`Nicht mitgeschrieben (${d.missing.length}): `);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(d.missing.join(', '), CW - lw);
    doc.text(lines, M + lw, y); y += lines.length * 4.5 + 4;
  }

  // Notenschlüssel
  if (d.keyRows && d.keyRows.length) {
    ensure(22); y += 1;
    section(d.keyTitle || 'Notenschlüssel');
    autoTable(doc, {
      ...base, startY: y, head: [d.keyRows.map((r) => r.label)], body: [d.keyRows.map((r) => r.range)],
      headStyles: { ...base.headStyles, halign: 'center' }, bodyStyles: { halign: 'center', fontSize: 8.5 },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // Bemerkungen: getippter Text oder leere Fläche zum Reinschreiben
  d.remarks.forEach((r) => {
    doc.setFontSize(9.5);
    const lines = r.text ? doc.splitTextToSize(r.text, CW - 8) : [];
    const h = Math.max(24, lines.length * 4.6 + 12);
    ensure(h + 4);
    doc.setDrawColor(...LINE); doc.roundedRect(M, y, CW, h, 2, 2);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...GREY); doc.text(r.label, M + 4, y + 5.5);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...INK);
    if (lines.length) doc.text(lines, M + 4, y + 11);
    y += h + 4;
  });

  return doc.output('blob');
}
