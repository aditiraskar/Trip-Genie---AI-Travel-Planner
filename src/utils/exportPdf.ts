import { jsPDF } from 'jspdf';
import { CurrencyCode, GeneratedTrip } from '../types/trip';

const PDF_CURRENCY_PREFIX: Record<CurrencyCode, string> = {
  INR: 'Rs. ',
  USD: '$',
  EUR: 'EUR ',
  GBP: 'GBP ',
  JPY: 'JPY ',
};

function formatPdfMoney(amount: number, currency: CurrencyCode): string {
  const prefix = PDF_CURRENCY_PREFIX[currency] ?? `${currency} `;
  return `${prefix}${Math.round(amount).toLocaleString('en-US')}`;
}

function safePdfText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022|\u00B7/g, '|')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u00A3/g, 'GBP ')
    .replace(/\u00A5/g, 'JPY ')
    .replace(/\u00B0/g, ' deg ')
    .replace(/\u2026/g, '...')
    // Keep printable ASCII + basic Latin-1 characters supported by Helvetica WinAnsi
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function exportTripToPdf(trip: GeneratedTrip): string {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 44;

  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 44;
    }
  };

  // Header Banner
  doc.setFillColor(11, 29, 58); // #0B1D3A Aegean Navy
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFillColor(13, 148, 136); // #0D9488 Ocean Teal accent stripe
  doc.rect(0, 88, pageWidth, 4, 'F');

  doc.setTextColor(125, 211, 252); // sky-300
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TRIPGENIE  |  PERSONALIZED TRAVEL ITINERARY', marginX, 28);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(safePdfText(trip.tripTitle), contentWidth) as string[];
  doc.text(titleLines[0] ?? 'Travel Itinerary', marginX, 52);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metaSummary = safePdfText(
    `${trip.input.destination}  |  ${trip.input.days} ${trip.input.days === 1 ? 'Day' : 'Days'}  |  ${trip.input.travelers} ${trip.input.travelers === 1 ? 'Traveler' : 'Travelers'}  |  ${trip.input.travelStyle}  |  Target ${formatPdfMoney(trip.input.budget, trip.input.currency)}`
  );
  doc.text(metaSummary, marginX, 72);

  y = 114;

  // Overview
  if (trip.overview) {
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const overviewLines = doc.splitTextToSize(safePdfText(trip.overview), contentWidth) as string[];
    doc.text(overviewLines, marginX, y);
    y += overviewLines.length * 14 + 14;
  }

  // Budget Summary & Breakdown Box
  const breakdown = trip.budgetBreakdown;
  const totalEst =
    breakdown.accommodation + breakdown.food + breakdown.transport + breakdown.activities;
  const delta = trip.input.budget - totalEst;
  const statusText =
    delta >= 0
      ? `Within target budget by ${formatPdfMoney(delta, trip.input.currency)}`
      : `Exceeds target budget by ${formatPdfMoney(Math.abs(delta), trip.input.currency)}`;

  ensureSpace(155);
  doc.setFillColor(244, 247, 251);
  doc.setDrawColor(220, 229, 240);
  doc.roundedRect(marginX, y, contentWidth, 134, 6, 6, 'FD');

  doc.setTextColor(11, 29, 58);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('BUDGET ESTIMATOR & EXPENSE DISTRIBUTION', marginX + 14, y + 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    `Est. Total: ${formatPdfMoney(totalEst, trip.input.currency)}`,
    pageWidth - marginX - 14,
    y + 20,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (delta >= 0) {
    doc.setTextColor(4, 120, 87);
  } else {
    doc.setTextColor(180, 83, 9);
  }
  doc.text(
    `${statusText}   (Target: ${formatPdfMoney(trip.input.budget, trip.input.currency)})`,
    marginX + 14,
    y + 36
  );

  // Proportional stacked bar
  const barX = marginX + 14;
  const barY = y + 48;
  const barW = contentWidth - 28;
  const barH = 10;
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(barX, barY, barW, barH, 3, 3, 'F');

  const categories: Array<{
    label: string;
    val: number;
    rgb: [number, number, number];
  }> = [
    { label: 'Accommodation', val: breakdown.accommodation, rgb: [15, 61, 94] },
    { label: 'Food & Dining', val: breakdown.food, rgb: [2, 132, 199] },
    { label: 'Local Transport', val: breakdown.transport, rgb: [249, 115, 22] },
    { label: 'Activities & Entry', val: breakdown.activities, rgb: [16, 185, 129] },
  ];

  if (totalEst > 0) {
    let cursorX = barX;
    for (const cat of categories) {
      const segW = (cat.val / totalEst) * barW;
      if (segW > 0.5) {
        doc.setFillColor(cat.rgb[0], cat.rgb[1], cat.rgb[2]);
        doc.rect(cursorX, barY, segW, barH, 'F');
        cursorX += segW;
      }
    }
  }

  // 2x2 Category legend grid
  categories.forEach((cat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cellX = barX + col * (barW / 2 + 8);
    const cellY = y + 78 + row * 22;
    const pct = totalEst > 0 ? Math.round((cat.val / totalEst) * 100) : 0;

    doc.setFillColor(cat.rgb[0], cat.rgb[1], cat.rgb[2]);
    doc.rect(cellX, cellY - 7, 8, 8, 'F');

    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(cat.label, cellX + 14, cellY);

    doc.setTextColor(11, 29, 58);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `${formatPdfMoney(cat.val, trip.input.currency)} (${pct}%)`,
      cellX + barW / 2 - 18,
      cellY,
      { align: 'right' }
    );
  });

  y += 154;

  // Day-by-Day Itinerary
  for (const day of trip.days) {
    const daySpend = day.stops.reduce((acc, s) => acc + s.estimatedCost, 0);
    ensureSpace(74);

    // Day Header Strip
    doc.setFillColor(240, 247, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(marginX, y, contentWidth, 40, 5, 5, 'FD');

    doc.setTextColor(2, 132, 199);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(
      safePdfText(`DAY ${day.dayNumber}${day.dateLabel ? ` | ${day.dateLabel}` : ''}`),
      marginX + 12,
      y + 15
    );

    doc.setTextColor(11, 29, 58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(safePdfText(day.theme), marginX + 12, y + 31);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 61, 94);
    doc.text(
      `Activity & Meal Spend: ${formatPdfMoney(daySpend, trip.input.currency)}`,
      pageWidth - marginX - 12,
      y + 24,
      { align: 'right' }
    );

    y += 50;

    if (day.summary) {
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9.5);
      const sumLines = doc.splitTextToSize(safePdfText(day.summary), contentWidth) as string[];
      ensureSpace(sumLines.length * 13 + 8);
      doc.text(sumLines, marginX, y);
      y += sumLines.length * 13 + 8;
    }

    day.stops.forEach((stop, stopIdx) => {
      const descLines = doc.splitTextToSize(
        safePdfText(stop.description),
        contentWidth - 34
      ) as string[];
      const tipText = stop.travelTip ? `Tip: ${safePdfText(stop.travelTip)}` : '';
      const tipLines = tipText
        ? (doc.splitTextToSize(tipText, contentWidth - 34) as string[])
        : [];
      const blockHeight = 42 + descLines.length * 12 + tipLines.length * 11 + 10;

      ensureSpace(blockHeight);

      // Number badge
      doc.setFillColor(15, 61, 94);
      doc.circle(marginX + 10, y + 8, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(String(stopIdx + 1), marginX + 10, y + 11, { align: 'center' });

      // Stop Meta
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const ratingPart = stop.rating != null ? `  |  Rating ${stop.rating.toFixed(1)}` : '';
      doc.text(
        safePdfText(`${stop.startTime} - ${stop.endTime}  |  ${stop.category}${ratingPart}`),
        marginX + 28,
        y + 6
      );

      // Stop Cost
      doc.setTextColor(11, 29, 58);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(
        stop.estimatedCost > 0 ? formatPdfMoney(stop.estimatedCost, trip.input.currency) : 'Free',
        pageWidth - marginX,
        y + 18,
        { align: 'right' }
      );

      // Stop Title
      doc.setTextColor(11, 29, 58);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(safePdfText(stop.name), marginX + 28, y + 20);

      let innerY = y + 32;

      if (stop.address) {
        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        const addrLines = doc.splitTextToSize(
          safePdfText(stop.address),
          contentWidth - 34
        ) as string[];
        doc.text(addrLines[0] ?? '', marginX + 28, innerY);
        innerY += 12;
      }

      if (descLines.length > 0) {
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.text(descLines, marginX + 28, innerY);
        innerY += descLines.length * 12;
      }

      if (tipLines.length > 0) {
        doc.setTextColor(13, 148, 136);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(tipLines, marginX + 28, innerY + 2);
        innerY += tipLines.length * 11 + 4;
      }

      doc.setDrawColor(226, 232, 240);
      doc.line(marginX + 28, innerY + 3, pageWidth - marginX, innerY + 3);
      y = innerY + 14;
    });

    y += 6;
  }

  // Recommended Stays
  if (trip.hotels.length > 0) {
    ensureSpace(64);
    doc.setTextColor(11, 29, 58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text('RECOMMENDED STAYS', marginX, y);
    y += 16;

    for (const hotel of trip.hotels) {
      const fitLines = doc.splitTextToSize(
        safePdfText(hotel.whyItFits),
        contentWidth - 110
      ) as string[];
      ensureSpace(34 + fitLines.length * 12);

      doc.setTextColor(11, 29, 58);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(safePdfText(hotel.name), marginX, y);

      doc.setTextColor(2, 132, 199);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(
        `${formatPdfMoney(hotel.estimatedNightlyRate, trip.input.currency)} / night`,
        pageWidth - marginX,
        y,
        { align: 'right' }
      );

      y += 13;
      if (fitLines.length > 0) {
        doc.setTextColor(71, 85, 105);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(fitLines, marginX, y);
        y += fitLines.length * 12 + 6;
      }
    }
    y += 6;
  }

  // Local Guide & Packing Essentials
  if (trip.localTransportGuide || trip.packingChecklist.length > 0) {
    ensureSpace(80);
    doc.setTextColor(11, 29, 58);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text('TRAVEL GUIDE & PACKING ESSENTIALS', marginX, y);
    y += 16;

    if (trip.localTransportGuide) {
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      const guideLines = doc.splitTextToSize(
        safePdfText(trip.localTransportGuide),
        contentWidth
      ) as string[];
      ensureSpace(guideLines.length * 12 + 8);
      doc.text(guideLines, marginX, y);
      y += guideLines.length * 12 + 8;
    }

    if (trip.bestTimeTip) {
      doc.setTextColor(15, 61, 94);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      const timeLines = doc.splitTextToSize(
        safePdfText(`Timing advice: ${trip.bestTimeTip}`),
        contentWidth
      ) as string[];
      ensureSpace(timeLines.length * 12 + 8);
      doc.text(timeLines, marginX, y);
      y += timeLines.length * 12 + 8;
    }

    if (trip.packingChecklist.length > 0) {
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      const packText = `Packing: ${trip.packingChecklist.map(safePdfText).join('  |  ')}`;
      const packLines = doc.splitTextToSize(packText, contentWidth) as string[];
      ensureSpace(packLines.length * 12 + 8);
      doc.text(packLines, marginX, y);
    }
  }

  // Page numbers footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Generated by TripGenie AI Travel Planner', marginX, pageHeight - 20);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 20, {
      align: 'right',
    });
  }

  const slug = safePdfText(trip.input.destination)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `tripgenie-${slug || 'itinerary'}-${trip.input.days}days.pdf`;

  doc.save(filename);
  return filename;
}
