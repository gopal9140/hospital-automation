export const BILL_CATEGORY_LABELS = {
  CONSULTATION: 'Doctor Consultation',
  ROOM_CHARGE: 'Hospital Ward & Bed Charges',
  LAB_TEST: 'Laboratory Diagnostic Test',
  PHARMACY: 'Pharmacy & Medicines',
  PROCEDURE: 'Medical Procedure',
  OTHER: 'Other Hospital Services',
};

export const INVOICE_STATUS_LABELS = {
  UNPAID: 'Payment Pending',
  PARTIALLY_PAID: 'Partially Paid (Balance Due)',
  PAID: 'Paid in Full',
  CANCELLED: 'Cancelled',
};

export const RX_STATUS_LABELS = {
  PENDING: 'Waiting at Pharmacy',
  PARTIALLY_DISPENSED: 'Partially Issued by Pharmacy',
  DISPENSED: 'Issued by Pharmacy',
  CANCELLED: 'Cancelled',
};

export const LAB_STATUS_LABELS = {
  ORDERED: 'Waiting for Sample Collection',
  SAMPLE_COLLECTED: 'Sample Collected',
  IN_PROGRESS: 'Testing in Progress',
  COMPLETED: 'Report Ready',
  CANCELLED: 'Cancelled',
};

export const APPT_STATUS_LABELS = {
  SCHEDULED: 'Booked (Check in on arrival)',
  CHECKED_IN: 'Checked In (Waiting for Doctor)',
  IN_CONSULTATION: 'With Doctor in Cabin',
  COMPLETED: 'Visit Completed',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Missed Visit',
};

export function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
