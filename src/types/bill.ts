export type SplitMode = 'itemized' | 'equal';

export type ExtraAllocationMode = 'proportional' | 'equal';

export type ValueMode = 'percent' | 'nominal';

export interface Participant {
  id: string;
  name: string;
  color: string;
  paid: boolean;
}

export interface BillItem {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
  participantIds: string[];
}

export interface ChargeInput {
  taxMode: ValueMode;
  taxPercent: number;
  taxNominal: number;
  serviceMode: ValueMode;
  servicePercent: number;
  serviceNominal: number;
  discountMode: ValueMode;
  discountPercent: number;
  discountNominal: number;
  extraFee: number;
  allocationMode: ExtraAllocationMode;
  discountAllocationMode?: ExtraAllocationMode;
}

export interface PaymentInfo {
  id: string;
  label: string;
  accountNumber: string;
  accountName: string;
}

export interface BillRecord {
  id: string;
  title: string;
  dateISO: string;
  mode: SplitMode;
  equalTotalAmount: number;
  participants: Participant[];
  items: BillItem[];
  charges: ChargeInput;
  receiptImageUri?: string;
  payerName?: string;
  paymentInfo?: PaymentInfo;
  notes?: string;
  updatedAt: string;
}

export interface PersonItemShare {
  itemId: string;
  itemName: string;
  qty: number;
  sharedWithCount: number;
  amount: number;
}

export interface PersonBreakdown {
  participant: Participant;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  extraFeeShare: number;
  discountShare: number;
  totalDue: number;
  items: PersonItemShare[];
}

export interface SplitSummary {
  itemsSubtotal: number;
  assignedSubtotal: number;
  unassignedSubtotal: number;
  unassignedItemsCount: number;
  taxAmount: number;
  serviceAmount: number;
  discountAmount: number;
  extraFeeAmount: number;
  grandTotal: number;
  totalCollected: number;
  totalRemaining: number;
  paidCount: number;
  breakdowns: PersonBreakdown[];
}
