const ALLOWED_TRANSITIONS = {
  pending: ['quote_sent', 'awaiting_deposit', 'confirmed', 'cancelled'],
  quote_sent: ['awaiting_deposit', 'confirmed', 'cancelled'],
  awaiting_deposit: ['confirmed', 'cancelled'],
  confirmed: ['in_progress', 'delivered', 'completed', 'cancelled', 'disputed'],
  in_progress: ['delivered', 'completed', 'disputed'],
  delivered: ['completed', 'disputed'],
  completed: [],
  cancelled: [],
  disputed: ['completed', 'cancelled'],
};

function canTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  return allowed.includes(nextStatus);
}

module.exports = { ALLOWED_TRANSITIONS, canTransition };
