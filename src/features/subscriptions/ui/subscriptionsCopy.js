/**
 * Labels every subscriptions screen shares (admin and public), as the delivery 3 mockups word
 * them, so the person file, Inscripciones, Paquetes, enrollment and Mi cuenta say the same thing.
 * A shown state comes from `subscriptionState` (domain), which adds 'expired' to the stored ones.
 */
export const STATE_LABEL = {
  pending: 'Pendiente',
  confirmed: 'Confirmada',
  rejected: 'Rechazada',
  cancelled: 'Anulada',
  expired: 'Vencida',
};

export const METHOD_LABEL = {
  cash: 'Efectivo',
  qr: 'QR',
  transfer: 'Transferencia',
  card: 'Tarjeta',
};

export const ORIGIN_LABEL = {
  course: 'Curso',
  package: 'Paquete',
  custom: 'Paquete personalizado',
  compensation: 'Compensación',
  single: 'Clase suelta',
};

export const PLAN_LABEL = {
  full: 'Completo',
  partial: 'Parcial',
};

/** An amount in soles, as the mockups show it: "S/ 160.00". */
export const formatSoles = (amount) => `S/ ${Number(amount).toFixed(2)}`;
