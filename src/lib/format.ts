import type { Profile } from '../types/database';

export function getDiscountedPrice(pricePerKg: number, discountPercent: number): number {
  const safePrice = Math.max(0, Number(pricePerKg) || 0);
  const safeDiscount = Math.min(95, Math.max(0, Number(discountPercent) || 0));
  return Math.round((safePrice * (1 - safeDiscount / 100)) * 100) / 100;
}

export function formatINR(amount: number): string {
  const value = Number(amount) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatKg(kg: number): string {
  const value = Number(kg) || 0;
  return `${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(value)} kg`;
}

export function formatPhoneForTel(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export function formatPhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export interface ProximityMatch {
  tier: number; // Lower is closer: 0 = exact PIN, 1 = village, 2 = district, 3 = state, 4 = PIN prefix, 5 = other
  label: string | null;
}

function normalizeText(value: string | null | undefined): string {
  return (value || '').trim().toLowerCase();
}

export function getProximityMatch(
  farmer: Profile | null,
  buyer: Profile | null
): ProximityMatch {
  if (!farmer || !buyer) {
    return { tier: 5, label: null };
  }

  const farmerPin = normalizeText(farmer.pincode);
  const buyerPin = normalizeText(buyer.pincode);
  const farmerVillage = normalizeText(farmer.village);
  const buyerVillage = normalizeText(buyer.village);
  const farmerDistrict = normalizeText(farmer.district);
  const buyerDistrict = normalizeText(buyer.district);
  const farmerState = normalizeText(farmer.state);
  const buyerState = normalizeText(buyer.state);

  if (farmerPin && buyerPin && farmerPin === buyerPin) {
    return { tier: 0, label: 'Same PIN Code' };
  }

  if (
    farmerVillage &&
    buyerVillage &&
    farmerVillage === buyerVillage &&
    (!farmerDistrict || !buyerDistrict || farmerDistrict === buyerDistrict)
  ) {
    return { tier: 1, label: 'Same Village' };
  }

  if (farmerDistrict && buyerDistrict && farmerDistrict === buyerDistrict) {
    return { tier: 2, label: 'Same District' };
  }

  if (farmerPin.length >= 3 && buyerPin.length >= 3 && farmerPin.slice(0, 3) === buyerPin.slice(0, 3)) {
    return { tier: 3, label: 'Nearby PIN Area' };
  }

  if (farmerState && buyerState && farmerState === buyerState) {
    return { tier: 4, label: 'Same State' };
  }

  return { tier: 5, label: null };
}
