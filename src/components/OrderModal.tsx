import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AlertCircle, Loader2, MapPin, Truck, UserCheck, X } from 'lucide-react';
import type { CropWithFarmer, DeliveryType } from '../types/database';
import { formatINR, formatKg, getDiscountedPrice } from '../lib/format';
import { placeCropOrder } from '../lib/marketData';
import { CropImage } from './CropImage';

interface OrderModalProps {
  supabase: SupabaseClient;
  crop: CropWithFarmer;
  buyerId: string;
  onClose: () => void;
  onOrderPlaced: () => void;
}

const DELIVERY_RATE_PER_KM = 10;

export function OrderModal({
  supabase,
  crop,
  buyerId,
  onClose,
  onOrderPlaced,
}: OrderModalProps) {
  const defaultQty = Math.min(1, Number(crop.quantity_kg) || 1);
  const [quantityInput, setQuantityInput] = useState(String(defaultQty));
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup');
  const [distanceInput, setDistanceInput] = useState('5');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const availableKg = Number(crop.quantity_kg) || 0;
  const qty = Math.max(0, Number(quantityInput) || 0);
  const distanceKm = deliveryType === 'farmer_delivery' ? Math.max(0, Number(distanceInput) || 0) : 0;

  const originalUnitPrice = Number(crop.price_per_kg) || 0;
  const discountPct = Number(crop.discount_percent) || 0;
  const finalUnitPrice = getDiscountedPrice(originalUnitPrice, discountPct);

  const cropSubtotal = Math.round(finalUnitPrice * qty * 100) / 100;
  const originalSubtotal = Math.round(originalUnitPrice * qty * 100) / 100;
  const discountSavings = Math.max(0, Math.round((originalSubtotal - cropSubtotal) * 100) / 100);
  const deliveryFee =
    deliveryType === 'farmer_delivery'
      ? Math.round(DELIVERY_RATE_PER_KM * distanceKm * 100) / 100
      : 0;
  const grandTotal = Math.round((cropSubtotal + deliveryFee) * 100) / 100;

  const farmerLocation = [
    crop.farmer?.village,
    crop.farmer?.district,
    crop.farmer?.state,
    crop.farmer?.pincode,
  ]
    .filter(Boolean)
    .join(', ');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (qty <= 0) {
      setError('Please enter a valid quantity greater than 0 kg.');
      return;
    }
    if (qty > availableKg) {
      setError(`Only ${formatKg(availableKg)} is currently available.`);
      return;
    }
    if (deliveryType === 'farmer_delivery' && (isNaN(distanceKm) || distanceKm <= 0)) {
      setError('Please enter the delivery distance in km (greater than 0).');
      return;
    }

    setSubmitting(true);
    try {
      await placeCropOrder(supabase, {
        crop,
        buyer_id: buyerId,
        quantity_kg: qty,
        delivery_type: deliveryType,
        distance_km: distanceKm,
        delivery_charge: deliveryFee,
        total_price: grandTotal,
      });
      onOrderPlaced();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#ECEAE2] px-6 py-4">
          <div>
            <h2
              id="order-modal-title"
              className="font-display text-xl font-semibold text-[#1C241D]"
            >
              Order {crop.crop_name}
            </h2>
            <p className="mt-0.5 text-xs text-[#525E53]">
              Sold by {crop.farmer?.full_name || 'Local Farmer'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order modal"
            className="rounded-lg p-1.5 text-[#525E53] hover:bg-[#F3F1EA] hover:text-[#1C241D]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Crop Summary */}
          <div className="flex items-center gap-4 rounded-lg border border-[#E3E1D8] bg-[#F8F7F3] p-3">
            <div className="h-16 w-20 shrink-0 overflow-hidden rounded-md bg-[#EAE7DD]">
              <CropImage
                src={crop.photo_url}
                alt={crop.crop_name}
                cropName={crop.crop_name}
                className="h-full w-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-sm text-[#1C241D] truncate">
                  {crop.crop_name}
                </span>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#1A4D2E] whitespace-nowrap">
                  {formatINR(finalUnitPrice)}/kg
                </span>
              </div>
              {farmerLocation && (
                <div className="mt-1 flex items-center gap-1 text-xs text-[#525E53]">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{farmerLocation}</span>
                </div>
              )}
              <p className="mt-1 font-mono text-xs tabular-nums text-[#6D7A6E]">
                Available Stock: {formatKg(availableKg)}
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Required Quantity */}
          <div>
            <label
              htmlFor="order-qty"
              className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
            >
              Required Quantity (kg)
            </label>
            <input
              id="order-qty"
              type="number"
              required
              min={0.5}
              max={availableKg}
              step="0.5"
              value={quantityInput}
              onChange={(e) => setQuantityInput(e.target.value)}
              className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
            />
          </div>

          {/* Delivery Option */}
          <div>
            <span className="block text-xs font-semibold text-[#3A4A3D] mb-2">
              Choose Delivery Option
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryType('pickup')}
                className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                  deliveryType === 'pickup'
                    ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                    : 'border-[#D4D1C5] bg-[#FFFFFF] text-[#525E53] hover:border-[#1A4D2E]/50'
                }`}
              >
                <UserCheck className="h-5 w-5 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold">Self Pickup by User</div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums">
                    Delivery Fee: ₹0
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryType('farmer_delivery')}
                className={`flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors ${
                  deliveryType === 'farmer_delivery'
                    ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                    : 'border-[#D4D1C5] bg-[#FFFFFF] text-[#525E53] hover:border-[#1A4D2E]/50'
                }`}
              >
                <Truck className="h-5 w-5 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold">Delivery by Farmer</div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums">
                    ₹10 per km
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Distance input for Delivery by Farmer */}
          {deliveryType === 'farmer_delivery' && (
            <div>
              <label
                htmlFor="order-distance"
                className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
              >
                Distance from Farm to Delivery Address (km)
              </label>
              <input
                id="order-distance"
                type="number"
                required
                min={1}
                step="0.5"
                value={distanceInput}
                onChange={(e) => setDistanceInput(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
              />
              <p className="mt-1 text-xs text-[#6D7A6E]">
                Delivery charge is calculated at ₹10 × {distanceKm || 0} km ={' '}
                <span className="font-mono font-semibold text-[#1C241D]">
                  {formatINR(deliveryFee)}
                </span>
              </p>
            </div>
          )}

          {/* Itemized Price Breakdown */}
          <div className="rounded-lg border border-[#E3E1D8] bg-[#F8F7F3] p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-[#525E53]">
              <span>
                Crop Subtotal ({qty || 0} kg × {formatINR(finalUnitPrice)})
              </span>
              <span className="font-mono tabular-nums font-medium text-[#1C241D]">
                {formatINR(cropSubtotal)}
              </span>
            </div>

            {discountSavings > 0 && (
              <div className="flex items-center justify-between text-xs text-[#B45309]">
                <span>Farmer Discount Applied ({discountPct}% off)</span>
                <span className="font-mono tabular-nums">− {formatINR(discountSavings)}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-[#525E53]">
              <span>
                Delivery Fee (
                {deliveryType === 'pickup'
                  ? 'Self Pickup'
                  : `${distanceKm || 0} km × ₹10`}
                )
              </span>
              <span className="font-mono tabular-nums font-medium text-[#1C241D]">
                {formatINR(deliveryFee)}
              </span>
            </div>

            <div className="border-t border-[#DCD9CE] pt-2.5 flex items-center justify-between">
              <span className="font-semibold text-[#1C241D]">Grand Total</span>
              <span className="font-mono text-xl font-semibold tabular-nums text-[#1A4D2E]">
                {formatINR(grandTotal)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D4D1C5] px-4 py-2.5 text-sm font-semibold text-[#525E53] hover:bg-[#F3F1EA]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1A4D2E] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>Place Order · {formatINR(grandTotal)}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
