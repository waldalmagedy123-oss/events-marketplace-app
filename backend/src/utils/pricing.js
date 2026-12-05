function calculatePricing({ totalAmount, depositPercent = 30, commissionPercent = 10 }) {
  const total = Number(totalAmount);
  if (Number.isNaN(total) || total <= 0) {
    throw new Error('المبلغ الإجمالي يجب أن يكون رقماً أكبر من الصفر');
  }

  const depPct = Math.min(Math.max(Number(depositPercent) || 0, 0), 100);
  const commPct = Math.min(Math.max(Number(commissionPercent) || 0, 0), 50);

  const depositAmount = Number(((total * depPct) / 100).toFixed(2));
  const commissionAmount = Number(((total * commPct) / 100).toFixed(2));
  const vendorNetAmount = Number((total - commissionAmount).toFixed(2));

  return {
    agreed_price: total,
    deposit_amount: depositAmount,
    commission_amount: commissionAmount,
    vendor_net_amount: vendorNetAmount,
  };
}

module.exports = { calculatePricing };
