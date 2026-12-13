import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  Sprout,
  X,
} from 'lucide-react';
import type { CropWithFarmer, OrderWithDetails, Profile } from '../types/database';
import {
  fetchMarketplaceCrops,
  fetchOrdersForBuyer,
  updateOrderStatus,
} from '../lib/marketData';
import {
  formatINR,
  formatKg,
  formatPhoneForTel,
  formatPhoneForWhatsApp,
  getDiscountedPrice,
  getProximityMatch,
} from '../lib/format';
import { CropImage } from './CropImage';
import { StatusBadge } from './StatusBadge';
import { OrderModal } from './OrderModal';
import type { ActiveTab } from './Navbar';

interface BuyerMarketplaceProps {
  supabase: SupabaseClient;
  profile: Profile;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

export function BuyerMarketplace({
  supabase,
  profile,
  activeTab,
  onTabChange,
}: BuyerMarketplaceProps) {
  const [crops, setCrops] = useState<CropWithFarmer[]>([]);
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Location & crop search filters
  const [searchQuery, setSearchQuery] = useState('');
  const [pincodeFilter, setPincodeFilter] = useState('');
  const [villageFilter, setVillageFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [prioritizeNearby, setPrioritizeNearby] = useState(true);
  const [onlyNearbyMatches, setOnlyNearbyMatches] = useState(false);

  // Order modal & cancellation state
  const [selectedCrop, setSelectedCrop] = useState<CropWithFarmer | null>(null);
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [marketCrops, buyerOrders] = await Promise.all([
        fetchMarketplaceCrops(supabase),
        fetchOrdersForBuyer(supabase, profile.id),
      ]);
      setCrops(marketCrops);
      setOrders(buyerOrders);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load marketplace data.',
      });
    } finally {
      setLoading(false);
    }
  }, [supabase, profile.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const uniqueStates = useMemo(() => {
    const set = new Set<string>();
    for (const c of crops) {
      if (c.farmer?.state) set.add(c.farmer.state);
    }
    return Array.from(set).sort();
  }, [crops]);

  const filteredCrops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pinQ = pincodeFilter.trim().toLowerCase();
    const vilQ = villageFilter.trim().toLowerCase();
    const distQ = districtFilter.trim().toLowerCase();
    const stateQ = stateFilter.trim().toLowerCase();

    const enriched = crops
      .map((crop) => ({
        crop,
        proximity: getProximityMatch(crop.farmer, profile),
      }))
      .filter(({ crop, proximity }) => {
        const f = crop.farmer;
        if (q) {
          const haystack = [
            crop.crop_name,
            f?.full_name,
            f?.village,
            f?.district,
            f?.state,
            f?.pincode,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        if (pinQ && !(f?.pincode || '').toLowerCase().includes(pinQ)) return false;
        if (vilQ && !(f?.village || '').toLowerCase().includes(vilQ)) return false;
        if (distQ && !(f?.district || '').toLowerCase().includes(distQ)) return false;
        if (stateQ && (f?.state || '').toLowerCase() !== stateQ) return false;
        if (onlyNearbyMatches && proximity.tier > 3) return false;
        return true;
      });

    if (prioritizeNearby) {
      enriched.sort((a, b) => a.proximity.tier - b.proximity.tier);
    }

    return enriched;
  }, [
    crops,
    profile,
    searchQuery,
    pincodeFilter,
    villageFilter,
    districtFilter,
    stateFilter,
    prioritizeNearby,
    onlyNearbyMatches,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery ||
      pincodeFilter ||
      villageFilter ||
      districtFilter ||
      stateFilter ||
      onlyNearbyMatches
  );

  const clearFilters = () => {
    setSearchQuery('');
    setPincodeFilter('');
    setVillageFilter('');
    setDistrictFilter('');
    setStateFilter('');
    setOnlyNearbyMatches(false);
  };

  const handleOrderPlaced = async () => {
    const cropName = selectedCrop?.crop_name || 'crop';
    setSelectedCrop(null);
    setFeedback({
      type: 'success',
      text: `Order placed for ${cropName}. Track status in My Orders.`,
    });
    await loadData();
    onTabChange('buyer_orders');
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingOrderId(orderId);
    setFeedback(null);
    try {
      await updateOrderStatus(supabase, orderId, 'cancelled');
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o))
      );
      setConfirmCancelOrderId(null);
      setFeedback({
        type: 'success',
        text: 'Order cancelled.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel order.',
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 border-b border-[#E3E1D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#1A4D2E]">
            Local Harvest Directory · Near {profile.village}, {profile.pincode}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1C241D]">
            {activeTab === 'marketplace'
              ? 'Fresh Crops from Nearby Farmers'
              : 'My Orders'}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#EAE7DD] p-1">
            <button
              type="button"
              onClick={() => onTabChange('marketplace')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'marketplace'
                  ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
                  : 'text-[#525E53] hover:text-[#1C241D]'
              }`}
            >
              Marketplace ({crops.length})
            </button>
            <button
              type="button"
              onClick={() => onTabChange('buyer_orders')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'buyer_orders'
                  ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
                  : 'text-[#525E53] hover:text-[#1C241D]'
              }`}
            >
              My Orders ({orders.length})
            </button>
          </div>

          <button
            type="button"
            onClick={loadData}
            aria-label="Refresh listings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-[#1A4D2E]/25 bg-[#1A4D2E]/8 text-[#1A4D2E]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* MARKETPLACE TAB */}
      {activeTab === 'marketplace' && (
        <section className="mt-6 space-y-6">
          {/* Location Search & Filter Controls */}
          <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-4 relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6D7A6E]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  placeholder="Search crop, farmer, or place..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] py-2 pl-9 pr-3 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                />
              </div>

              <div className="md:col-span-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="PIN Code"
                  value={pincodeFilter}
                  onChange={(e) => setPincodeFilter(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 font-mono text-sm tabular-nums text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                />
              </div>

              <div className="md:col-span-2">
                <input
                  type="text"
                  placeholder="Village"
                  value={villageFilter}
                  onChange={(e) => setVillageFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                />
              </div>

              <div className="md:col-span-2">
                <input
                  type="text"
                  placeholder="District"
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter by state"
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                >
                  <option value="">All States</option>
                  {uniqueStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2] pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#3A4A3D] font-medium">
                  <input
                    type="checkbox"
                    checked={prioritizeNearby}
                    onChange={(e) => setPrioritizeNearby(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D4D1C5] accent-[#1A4D2E]"
                  />
                  <span>Prioritize farmers closest to my PIN ({profile.pincode || 'saved location'})</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-[#3A4A3D] font-medium">
                  <input
                    type="checkbox"
                    checked={onlyNearbyMatches}
                    onChange={(e) => setOnlyNearbyMatches(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D4D1C5] accent-[#1A4D2E]"
                  />
                  <span>Local district / PIN area only</span>
                </label>
              </div>

              <div className="flex items-center gap-3 text-[#525E53]">
                <span className="font-mono tabular-nums">
                  {filteredCrops.length} {filteredCrops.length === 1 ? 'listing' : 'listings'}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="font-semibold text-[#1A4D2E] hover:underline"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Crop Grid */}
          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div
                  key={idx}
                  className="h-96 animate-pulse rounded-xl border border-[#E3E1D8] bg-[#FFFFFF]"
                />
              ))}
            </div>
          ) : filteredCrops.length === 0 ? (
            <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-10 text-center">
              <Sprout className="mx-auto h-10 w-10 text-[#6D7A6E]" aria-hidden="true" />
              <h2 className="mt-3 font-display text-xl font-semibold text-[#1C241D]">
                No matching crops found
              </h2>
              <p className="mt-1.5 text-sm text-[#525E53]">
                {hasActiveFilters
                  ? 'Try clearing or broadening your PIN code, village, or district filters.'
                  : 'No farmers have active crop stock listed right now. Check back soon.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 rounded-lg bg-[#1A4D2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#133A22]"
                >
                  Show All Available Crops
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCrops.map(({ crop, proximity }) => {
                const farmer = crop.farmer;
                const finalPrice = getDiscountedPrice(
                  crop.price_per_kg,
                  crop.discount_percent
                );
                const hasDiscount = Number(crop.discount_percent) > 0;
                const isCloseMatch = proximity.tier <= 2;

                const locationParts = [
                  farmer?.village,
                  farmer?.district,
                  farmer?.state,
                ].filter(Boolean);
                const locationText = locationParts.join(', ');

                return (
                  <article
                    key={crop.id}
                    className={`flex flex-col overflow-hidden rounded-xl border bg-[#FFFFFF] transition-transform duration-150 hover:-translate-y-0.5 ${
                      isCloseMatch
                        ? 'border-[#1A4D2E]/45'
                        : 'border-[#E3E1D8]'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFEDE6]">
                      <CropImage
                        src={crop.photo_url}
                        alt={`${crop.crop_name} from ${farmer?.full_name || 'local farmer'}`}
                        cropName={crop.crop_name}
                        className="h-full w-full"
                      />
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        {/* Quiet 1-line location proximity kicker */}
                        <div className="flex items-center justify-between gap-2 text-xs text-[#525E53]">
                          <span className="truncate font-medium text-[#1A4D2E]">
                            {proximity.label || 'Regional Farm'}
                          </span>
                          <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
                            {formatKg(crop.quantity_kg)} available
                          </span>
                        </div>

                        <h2 className="mt-1.5 font-sans text-lg font-semibold text-[#1C241D]">
                          {crop.crop_name}
                        </h2>

                        {/* Pricing */}
                        <div className="mt-2.5 flex flex-wrap items-baseline gap-2.5">
                          <span className="font-mono text-xl font-semibold tabular-nums text-[#1A4D2E]">
                            {formatINR(finalPrice)}
                            <span className="text-xs font-normal text-[#525E53]">/kg</span>
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="font-mono text-sm tabular-nums text-[#8B9388] line-through">
                                {formatINR(crop.price_per_kg)}/kg
                              </span>
                              <span className="text-xs font-semibold text-[#B45309]">
                                {crop.discount_percent}% off
                              </span>
                            </>
                          )}
                        </div>

                        {/* Farmer & Address */}
                        <div className="mt-4 border-t border-[#ECEAE2] pt-3 space-y-1 text-xs text-[#525E53]">
                          <p className="font-semibold text-[#1C241D]">
                            {farmer?.full_name || 'Verified Farmer'}
                          </p>
                          <div className="flex items-start gap-1.5">
                            <MapPin
                              className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#6D7A6E]"
                              aria-hidden="true"
                            />
                            <span>
                              {locationText || 'Local Village'}
                              {farmer?.pincode ? ` - ${farmer.pincode}` : ''}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Contact & Order Actions */}
                      <div className="mt-5 space-y-2.5">
                        {farmer?.phone && (
                          <div className="grid grid-cols-2 gap-2">
                            <a
                              href={`tel:${formatPhoneForTel(farmer.phone)}`}
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D4D1C5] py-2 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA] whitespace-nowrap"
                            >
                              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Call Farmer</span>
                            </a>
                            <a
                              href={`https://wa.me/${formatPhoneForWhatsApp(farmer.phone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1A4D2E]/35 py-2 text-xs font-semibold text-[#1A4D2E] hover:bg-[#1A4D2E]/8 whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>WhatsApp</span>
                            </a>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectedCrop(crop)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A22]"
                        >
                          <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                          <span>Order Crop</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* MY ORDERS TAB */}
      {activeTab === 'buyer_orders' && (
        <section className="mt-6">
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-28 animate-pulse rounded-xl border border-[#E3E1D8] bg-[#FFFFFF]"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-[#6D7A6E]" aria-hidden="true" />
              <h2 className="mt-3 font-display text-xl font-semibold text-[#1C241D]">
                No orders placed yet
              </h2>
              <p className="mt-1.5 text-sm text-[#525E53]">
                Browse fresh produce from local farmers and place an order for pickup or farm-direct delivery.
              </p>
              <button
                type="button"
                onClick={() => onTabChange('marketplace')}
                className="mt-5 rounded-lg bg-[#1A4D2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#133A22]"
              >
                Browse Marketplace
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const farmer = order.farmer;
                const farmerLocation = [
                  farmer?.village,
                  farmer?.district,
                  farmer?.pincode,
                ]
                  .filter(Boolean)
                  .join(', ');
                const cropSubtotal = Math.max(
                  0,
                  Math.round((Number(order.total_price) - Number(order.delivery_charge)) * 100) /
                    100
                );

                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-5 sm:p-6"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-[#EFEDE6]">
                          <CropImage
                            src={order.crop?.photo_url}
                            alt={order.crop?.crop_name || 'Ordered crop'}
                            cropName={order.crop?.crop_name || 'Crop'}
                            className="h-full w-full"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="font-sans text-base font-semibold text-[#1C241D]">
                              {order.crop?.crop_name || 'Crop Order'}
                            </h2>
                            <span className="text-xs text-[#525E53]">·</span>
                            <span className="font-mono text-sm font-semibold tabular-nums text-[#1A4D2E]">
                              {formatKg(order.quantity_kg)}
                            </span>
                            <StatusBadge status={order.status} />
                          </div>

                          <p className="text-xs text-[#525E53]">
                            Farmer:{' '}
                            <strong className="font-semibold text-[#1C241D]">
                              {farmer?.full_name || 'Local Farmer'}
                            </strong>
                            {farmerLocation ? ` · ${farmerLocation}` : ''}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#525E53]">
                            <span>
                              {order.delivery_type === 'pickup'
                                ? 'Self Pickup by User (₹0 delivery)'
                                : `Delivery by Farmer · ${order.distance_km} km`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Crop: {formatINR(cropSubtotal)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Delivery: {formatINR(order.delivery_charge)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-[#ECEAE2] pt-4 lg:border-t-0 lg:pt-0">
                        <div className="lg:text-right">
                          <span className="block text-xs text-[#525E53]">Grand Total</span>
                          <span className="font-mono text-xl font-semibold tabular-nums text-[#1A4D2E]">
                            {formatINR(order.total_price)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {farmer?.phone && (
                            <>
                              <a
                                href={`tel:${formatPhoneForTel(farmer.phone)}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D1C5] px-3 py-2 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA] whitespace-nowrap"
                              >
                                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Call</span>
                              </a>
                              <a
                                href={`https://wa.me/${formatPhoneForWhatsApp(farmer.phone)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A4D2E]/30 px-3 py-2 text-xs font-semibold text-[#1A4D2E] hover:bg-[#1A4D2E]/8 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>WhatsApp</span>
                              </a>
                            </>
                          )}

                          {order.status !== 'cancelled' && (
                            confirmCancelOrderId === order.id ? (
                              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5">
                                <span className="text-xs font-medium text-red-900">
                                  Cancel?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelOrderId(null)}
                                  className="text-xs font-semibold text-[#525E53]"
                                >
                                  No
                                </button>
                                <button
                                  type="button"
                                  disabled={cancellingOrderId === order.id}
                                  onClick={() => handleCancelOrder(order.id)}
                                  className="rounded bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                                >
                                  {cancellingOrderId === order.id ? 'Cancelling...' : 'Yes, Cancel'}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelOrderId(order.id)}
                                className="rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 whitespace-nowrap"
                              >
                                Cancel Order
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Order Modal */}
      {selectedCrop && (
        <OrderModal
          supabase={supabase}
          crop={selectedCrop}
          buyerId={profile.id}
          onClose={() => setSelectedCrop(null)}
          onOrderPlaced={handleOrderPlaced}
        />
      )}
    </main>
  );
}
