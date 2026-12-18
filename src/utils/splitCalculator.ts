import {
  BillRecord,
  PersonBreakdown,
  PersonItemShare,
  SplitSummary,
} from '../types/bill';
import { formatDateShort, formatRupiah } from './formatters';

/**
 * Distributes an integer `totalAmount` across `weights` using the Largest Remainder
 * (Hamilton) method so the rounded integer parts sum to `totalAmount` exactly.
 */
export function allocateIntegersProportionally(
  totalAmount: number,
  weights: number[]
): number[] {
  const count = weights.length;
  if (count === 0) return [];
  const roundedTotal = Math.round(totalAmount);
  if (roundedTotal === 0) return new Array(count).fill(0);

  const sign = roundedTotal < 0 ? -1 : 1;
  const absTotal = Math.abs(roundedTotal);
  const safeWeights = weights.map((w) => (w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((acc, w) => acc + w, 0);

  const effectiveWeights =
    weightSum > 0 ? safeWeights : new Array(count).fill(1);
  const effectiveSum =
    weightSum > 0 ? weightSum : count;

  const exactShares = effectiveWeights.map((w) => (absTotal * w) / effectiveSum);
  const floored = exactShares.map((val) => Math.floor(val));
  let remainder = absTotal - floored.reduce((acc, val) => acc + val, 0);

  const remainders = exactShares
    .map((val, index) => ({ index, frac: val - floored[index] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floored[remainders[i % count].index] += 1;
  }

  return floored.map((val) => (val === 0 ? 0 : val * sign));
}

function computeCharges(baseSubtotal: number, bill: BillRecord) {
  const { charges } = bill;
  const taxAmount =
    charges.taxMode === 'percent'
      ? Math.round((baseSubtotal * Math.max(0, charges.taxPercent)) / 100)
      : Math.round(Math.max(0, charges.taxNominal));

  const serviceAmount =
    charges.serviceMode === 'percent'
      ? Math.round((baseSubtotal * Math.max(0, charges.servicePercent)) / 100)
      : Math.round(Math.max(0, charges.serviceNominal));

  const extraFeeAmount = Math.round(Math.max(0, charges.extraFee));

  const rawDiscount =
    charges.discountMode === 'percent'
      ? Math.round((baseSubtotal * Math.max(0, charges.discountPercent)) / 100)
      : Math.round(Math.max(0, charges.discountNominal));

  const maxAllowableDiscount = baseSubtotal + taxAmount + serviceAmount + extraFeeAmount;
  const discountAmount = Math.min(rawDiscount, Math.max(0, maxAllowableDiscount));

  const grandTotal = Math.max(
    0,
    baseSubtotal + taxAmount + serviceAmount + extraFeeAmount - discountAmount
  );

  return {
    taxAmount,
    serviceAmount,
    extraFeeAmount,
    discountAmount,
    grandTotal,
  };
}

export function calculateSplit(bill: BillRecord): SplitSummary {
  const participants = bill.participants;
  const participantCount = participants.length;

  if (bill.mode === 'equal') {
    const baseAmount = Math.round(Math.max(0, bill.equalTotalAmount));
    const {
      taxAmount,
      serviceAmount,
      extraFeeAmount,
      discountAmount,
      grandTotal,
    } = computeCharges(baseAmount, bill);

    const equalWeights = participants.map(() => 1);
    const totalShares = allocateIntegersProportionally(grandTotal, equalWeights);
    const baseShares = allocateIntegersProportionally(baseAmount, equalWeights);
    const taxShares = allocateIntegersProportionally(taxAmount, equalWeights);
    const serviceShares = allocateIntegersProportionally(serviceAmount, equalWeights);
    const extraShares = allocateIntegersProportionally(extraFeeAmount, equalWeights);
    const discountShares = allocateIntegersProportionally(discountAmount, equalWeights);

    const breakdowns: PersonBreakdown[] = participants.map((participant, idx) => ({
      participant,
      itemsSubtotal: baseShares[idx] ?? 0,
      taxShare: taxShares[idx] ?? 0,
      serviceShare: serviceShares[idx] ?? 0,
      extraFeeShare: extraShares[idx] ?? 0,
      discountShare: discountShares[idx] ?? 0,
      totalDue: totalShares[idx] ?? 0,
      items: [],
    }));

    const paidCount = breakdowns.filter((b) => b.participant.paid).length;
    const totalCollected = breakdowns
      .filter((b) => b.participant.paid)
      .reduce((sum, b) => sum + b.totalDue, 0);

    return {
      itemsSubtotal: baseAmount,
      assignedSubtotal: participantCount > 0 ? baseAmount : 0,
      unassignedSubtotal: participantCount > 0 ? 0 : baseAmount,
      unassignedItemsCount: 0,
      taxAmount,
      serviceAmount,
      discountAmount,
      extraFeeAmount,
      grandTotal,
      totalCollected,
      totalRemaining: Math.max(0, grandTotal - totalCollected),
      paidCount,
      breakdowns,
    };
  }

  // Itemized split mode
  const participantIdsSet = new Set(participants.map((p) => p.id));
  let itemsSubtotal = 0;
  let assignedSubtotal = 0;
  let unassignedSubtotal = 0;
  let unassignedItemsCount = 0;

  const personItemsMap = new Map<string, PersonItemShare[]>();
  const personExactSubtotalMap = new Map<string, number>();

  for (const p of participants) {
    personItemsMap.set(p.id, []);
    personExactSubtotalMap.set(p.id, 0);
  }

  for (const item of bill.items) {
    const lineTotal = Math.round(Math.max(0, item.unitPrice) * Math.max(1, item.qty));
    itemsSubtotal += lineTotal;

    const validAssignees = item.participantIds.filter((id) => participantIdsSet.has(id));
    if (validAssignees.length === 0) {
      unassignedSubtotal += lineTotal;
      unassignedItemsCount += 1;
      continue;
    }

    assignedSubtotal += lineTotal;
    const perPersonExact = lineTotal / validAssignees.length;
    const perPersonRoundedList = allocateIntegersProportionally(
      lineTotal,
      validAssignees.map(() => 1)
    );

    validAssignees.forEach((pid, idx) => {
      const current = personExactSubtotalMap.get(pid) ?? 0;
      personExactSubtotalMap.set(pid, current + perPersonExact);
      const list = personItemsMap.get(pid) ?? [];
      list.push({
        itemId: item.id,
        itemName: item.name,
        qty: item.qty,
        sharedWithCount: validAssignees.length,
        amount: perPersonRoundedList[idx] ?? 0,
      });
      personItemsMap.set(pid, list);
    });
  }

  const {
    taxAmount,
    serviceAmount,
    extraFeeAmount,
    discountAmount,
    grandTotal,
  } = computeCharges(itemsSubtotal, bill);

  if (participantCount === 0) {
    return {
      itemsSubtotal,
      assignedSubtotal: 0,
      unassignedSubtotal: itemsSubtotal,
      unassignedItemsCount: bill.items.length,
      taxAmount,
      serviceAmount,
      discountAmount,
      extraFeeAmount,
      grandTotal,
      totalCollected: 0,
      totalRemaining: grandTotal,
      paidCount: 0,
      breakdowns: [],
    };
  }

  const exactSubtotals = participants.map((p) => personExactSubtotalMap.get(p.id) ?? 0);
  const equalWeights = participants.map(() => 1);
  const feeWeights =
    bill.charges.allocationMode === 'proportional' && assignedSubtotal > 0
      ? exactSubtotals
      : equalWeights;
  const discountAllocationMode =
    bill.charges.discountAllocationMode ?? bill.charges.allocationMode;
  const discountWeights =
    discountAllocationMode === 'proportional' && assignedSubtotal > 0
      ? exactSubtotals
      : equalWeights;

  // When items are unassigned, allocate charges across the assigned portion proportionally,
  // or distribute full charges when all items are assigned.
  const assignedRatio = itemsSubtotal > 0 ? assignedSubtotal / itemsSubtotal : 1;
  const effectiveTax = Math.round(taxAmount * assignedRatio);
  const effectiveService = Math.round(serviceAmount * assignedRatio);
  const effectiveExtra = Math.round(extraFeeAmount * assignedRatio);
  const effectiveDiscount = Math.round(discountAmount * assignedRatio);

  const itemSubtotalShares = allocateIntegersProportionally(assignedSubtotal, exactSubtotals);
  const taxShares = allocateIntegersProportionally(effectiveTax, feeWeights);
  const serviceShares = allocateIntegersProportionally(effectiveService, feeWeights);
  const extraShares = allocateIntegersProportionally(effectiveExtra, feeWeights);
  const discountShares = allocateIntegersProportionally(effectiveDiscount, discountWeights);

  const assignableGrandTotal = Math.max(
    0,
    assignedSubtotal + effectiveTax + effectiveService + effectiveExtra - effectiveDiscount
  );

  // Combine per-person shares and reconcile any 1-rupiah difference against assignableGrandTotal
  const rawPersonTotals = participants.map((_, idx) =>
    Math.max(
      0,
      itemSubtotalShares[idx] +
        taxShares[idx] +
        serviceShares[idx] +
        extraShares[idx] -
        discountShares[idx]
    )
  );
  const rawTotalSum = rawPersonTotals.reduce((a, b) => a + b, 0);
  const reconciledTotals =
    rawTotalSum === assignableGrandTotal
      ? rawPersonTotals
      : allocateIntegersProportionally(assignableGrandTotal, rawPersonTotals);

  const breakdowns: PersonBreakdown[] = participants.map((participant, idx) => ({
    participant,
    itemsSubtotal: itemSubtotalShares[idx] ?? 0,
    taxShare: taxShares[idx] ?? 0,
    serviceShare: serviceShares[idx] ?? 0,
    extraFeeShare: extraShares[idx] ?? 0,
    discountShare: discountShares[idx] ?? 0,
    totalDue: reconciledTotals[idx] ?? 0,
    items: personItemsMap.get(participant.id) ?? [],
  }));

  const paidCount = breakdowns.filter((b) => b.participant.paid).length;
  const totalCollected = breakdowns
    .filter((b) => b.participant.paid)
    .reduce((sum, b) => sum + b.totalDue, 0);

  return {
    itemsSubtotal,
    assignedSubtotal,
    unassignedSubtotal,
    unassignedItemsCount,
    taxAmount,
    serviceAmount,
    discountAmount,
    extraFeeAmount,
    grandTotal,
    totalCollected,
    totalRemaining: Math.max(0, grandTotal - totalCollected),
    paidCount,
    breakdowns,
  };
}

export function buildWhatsAppShareText(
  bill: BillRecord,
  summary: SplitSummary,
  selectedParticipantIds?: string[]
): string {
  const lines: string[] = [];
  const title = bill.title.trim() || 'Patungan Bareng';
  const selectedSet = selectedParticipantIds ? new Set(selectedParticipantIds) : null;
  const targetBreakdowns = selectedSet
    ? summary.breakdowns.filter((b) => selectedSet.has(b.participant.id))
    : summary.breakdowns;
  const isSingleSelected =
    selectedSet !== null && targetBreakdowns.length === 1;
  const isSubset =
    selectedSet !== null &&
    targetBreakdowns.length > 0 &&
    targetBreakdowns.length < summary.breakdowns.length;
  const selectedTotal = targetBreakdowns.reduce((sum, b) => sum + b.totalDue, 0);

  if (isSingleSelected) {
    const person = targetBreakdowns[0];
    lines.push(`🧾 *Tagihan: ${title}*`);
    lines.push(`📅 ${formatDateShort(bill.dateISO)}`);
    lines.push(
      `👤 *${person.participant.name}*: *${formatRupiah(person.totalDue)}*${
        person.participant.paid ? ' ✅ Lunas' : ''
      }`
    );

    if (bill.mode === 'itemized') {
      const hasAnyDetail =
        person.items.length > 0 ||
        person.taxShare > 0 ||
        person.serviceShare > 0 ||
        person.extraFeeShare > 0 ||
        person.discountShare > 0;
      if (hasAnyDetail) {
        lines.push('');
        lines.push('*Rincian:*');
        person.items.forEach((item) => {
          const shareTag = item.sharedWithCount > 1 ? ` (÷${item.sharedWithCount})` : '';
          lines.push(`• ${item.qty}x ${item.itemName}${shareTag} — ${formatRupiah(item.amount)}`);
        });
        if (person.taxShare > 0) lines.push(`• Pajak — ${formatRupiah(person.taxShare)}`);
        if (person.serviceShare > 0) lines.push(`• Service — ${formatRupiah(person.serviceShare)}`);
        if (person.extraFeeShare > 0) lines.push(`• Lainnya — ${formatRupiah(person.extraFeeShare)}`);
        if (person.discountShare > 0) lines.push(`• Diskon — -${formatRupiah(person.discountShare)}`);
      }
    } else {
      lines.push(`👥 Bagi Rata (${summary.breakdowns.length} orang)`);
    }
  } else {
    lines.push(`🧾 *Order: ${title}*`);
    lines.push(`📅 ${formatDateShort(bill.dateISO)}`);
    if (isSubset) {
      lines.push(
        `💰 *Total (${targetBreakdowns.length} orang): ${formatRupiah(selectedTotal)}*`
      );
    } else {
      lines.push(`💰 *Total Tagihan: ${formatRupiah(summary.grandTotal)}*`);
    }

    if (bill.mode === 'itemized') {
      const extras: string[] = [];
      if (summary.taxAmount > 0) extras.push(`Pajak ${formatRupiah(summary.taxAmount)}`);
      if (summary.serviceAmount > 0) extras.push(`Service ${formatRupiah(summary.serviceAmount)}`);
      if (summary.extraFeeAmount > 0) extras.push(`Lainnya ${formatRupiah(summary.extraFeeAmount)}`);
      if (summary.discountAmount > 0) extras.push(`Diskon -${formatRupiah(summary.discountAmount)}`);
      if (extras.length > 0 && !isSubset) {
        lines.push(`📌 Termasuk: ${extras.join(' • ')}`);
      }
    } else {
      lines.push(`👥 Bagi Rata (${summary.breakdowns.length} orang)`);
    }

    lines.push('');
    lines.push('*Rincian Per Orang:*');

    targetBreakdowns.forEach((b, idx) => {
      const status = b.participant.paid ? ' ✅ Lunas' : '';
      lines.push(`${idx + 1}. *${b.participant.name}*: *${formatRupiah(b.totalDue)}*${status}`);
      if (bill.mode === 'itemized' && b.items.length > 0) {
        b.items.forEach((item) => {
          const shareTag = item.sharedWithCount > 1 ? ` (÷${item.sharedWithCount})` : '';
          lines.push(`   • ${item.qty}x ${item.itemName}${shareTag} — ${formatRupiah(item.amount)}`);
        });
      }
    });
  }

  if (summary.unassignedItemsCount > 0 && !isSubset && !isSingleSelected) {
    lines.push('');
    lines.push(
      `⚠️ Catatan: ${summary.unassignedItemsCount} item (${formatRupiah(summary.unassignedSubtotal)}) belum dipilih pesertanya.`
    );
  }

  if (bill.paymentInfo && bill.paymentInfo.accountNumber.trim()) {
    lines.push('');
    lines.push('💳 *Transfer ke:*');
    lines.push(
      `${bill.paymentInfo.label}: *${bill.paymentInfo.accountNumber}*` +
        (bill.paymentInfo.accountName ? ` a.n ${bill.paymentInfo.accountName}` : '')
    );
  } else if (bill.payerName?.trim()) {
    lines.push('');
    lines.push(`💳 Transfer ke: *${bill.payerName.trim()}*`);
  }

  lines.push('');
  lines.push('_Dihitung pakai Patungin App_');

  return lines.join('\n');
}
