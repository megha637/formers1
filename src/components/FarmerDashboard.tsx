import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Package,
  Percent,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { Crop, OrderWithDetails, Profile } from '../types/database';
import {
  createCropListing,
  deleteCropListing,
  fetchFarmerCrops,
  fetchOrdersForFarmer,
  updateCropDiscount,
  updateOrderStatus,
  uploadCropPhoto,
} from '../lib/marketData';
import {
  formatINR,
  formatKg,
  formatPhoneForTel,
  formatPhoneForWhatsApp,
  getDiscountedPrice,
} from '../lib/format';
import { CropImage } from './CropImage';
import { StatusBadge } from './StatusBadge';
import type { ActiveTab } from './Navbar';

interface FarmerDashboardProps {
  supabase: SupabaseClient;
  profile: Profile;
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
}

export function FarmerDashboard({
  supabase,
  profile,
  activeTab,
  onTabChange,
}: FarmerDashboardProps) {
  const [crops, setCrops] = useState<Crop[]>([]);
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Add Crop form state
  const [cropName, setCropName] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [pricePerKg, setPricePerKg] = useState('');
  const [initialDiscount, setInitialDiscount] = useState('0');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submittingCrop, setSubmittingCrop] = useState(false);

  // Live webcam preview state
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Manage crops discount editing & delete confirmation state
  const [discountEdits, setDiscountEdits] = useState<Record<string, string>>({});
  const [savingDiscountId, setSavingDiscountId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Order status update state
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [cropRows, orderRows] = await Promise.all([
        fetchFarmerCrops(supabase, profile.id),
        fetchOrdersForFarmer(supabase, profile.id),
      ]);
      setCrops(cropRows);
      setOrders(orderRows);

      const initialEdits: Record<string, string> = {};
      for (const c of cropRows) {
        initialEdits[c.id] = String(c.discount_percent ?? 0);
      }
      setDiscountEdits(initialEdits);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load farmer data.',
      });
    } finally {
      setLoadingData(false);
    }
  }, [supabase, profile.id]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopWebcam();
    };
  }, [stopWebcam]);

  useEffect(() => {
    if (activeTab !== 'farmer_add') {
      stopWebcam();
    }
  }, [activeTab, stopWebcam]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopWebcam();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setWebcamError('');
  };

  const startWebcam = async () => {
    setWebcamError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setWebcamError('Camera preview is not supported in this browser. Use Take Photo or Upload File.');
      return;
    }

    try {
      stopWebcam();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setWebcamError(
        err instanceof Error
          ? `Camera access unavailable: ${err.message}`
          : 'Could not access device camera.'
      );
    }
  };

  const captureFromWebcam = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `crop-capture-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setSelectedFile(capturedFile);
        setPreviewUrl(URL.createObjectURL(capturedFile));
        stopWebcam();
      },
      'image/jpeg',
      0.88
    );
  };

  const clearSelectedPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  const handleAddCrop = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const parsedQty = Number(quantityKg);
    const parsedPrice = Number(pricePerKg);
    const parsedDiscount = Math.min(95, Math.max(0, Number(initialDiscount) || 0));

    if (!cropName.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a crop name.' });
      return;
    }
    if (isNaN(parsedQty) || parsedQty <= 0) {
      setFeedback({ type: 'error', text: 'Available quantity must be greater than 0 kg.' });
      return;
    }
    if (isNaN(parsedPrice) || parsedPrice <= 0) {
      setFeedback({ type: 'error', text: 'Price per kg must be greater than ₹0.' });
      return;
    }

    setSubmittingCrop(true);
    try {
      let photoUrl: string | null = null;
      if (selectedFile) {
        photoUrl = await uploadCropPhoto(supabase, profile.id, selectedFile);
      }

      const created = await createCropListing(supabase, {
        farmer_id: profile.id,
        crop_name: cropName.trim(),
        photo_url: photoUrl,
        quantity_kg: parsedQty,
        price_per_kg: parsedPrice,
        discount_percent: parsedDiscount,
      });

      setCrops((prev) => [created, ...prev]);
      setDiscountEdits((prev) => ({
        ...prev,
        [created.id]: String(created.discount_percent ?? 0),
      }));

      setCropName('');
      setQuantityKg('');
      setPricePerKg('');
      setInitialDiscount('0');
      clearSelectedPhoto();

      setFeedback({
        type: 'success',
        text: `${created.crop_name} listed in the marketplace.`,
      });
      onTabChange('farmer_crops');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to list crop.',
      });
    } finally {
      setSubmittingCrop(false);
    }
  };

  const handleSaveDiscount = async (crop: Crop) => {
    const raw = discountEdits[crop.id] ?? '0';
    const nextDiscount = Math.min(95, Math.max(0, Number(raw) || 0));

    setSavingDiscountId(crop.id);
    setFeedback(null);
    try {
      await updateCropDiscount(supabase, crop.id, nextDiscount);
      setCrops((prev) =>
        prev.map((item) =>
          item.id === crop.id ? { ...item, discount_percent: nextDiscount } : item
        )
      );
      setDiscountEdits((prev) => ({ ...prev, [crop.id]: String(nextDiscount) }));
      setFeedback({
        type: 'success',
        text: `Updated discount for ${crop.crop_name} to ${nextDiscount}%.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update discount.',
      });
    } finally {
      setSavingDiscountId(null);
    }
  };

  const handleDeleteCrop = async (crop: Crop) => {
    setDeletingId(crop.id);
    setFeedback(null);
    try {
      await deleteCropListing(supabase, crop.id);
      setCrops((prev) => prev.filter((item) => item.id !== crop.id));
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        text: `Removed ${crop.crop_name} from your listings.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? `Unable to delete ${crop.crop_name}: ${err.message}`
            : 'Unable to delete crop listing.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleOrderStatus = async (orderId: string, nextStatus: 'confirmed' | 'cancelled') => {
    setUpdatingOrderId(orderId);
    setFeedback(null);
    try {
      await updateOrderStatus(supabase, orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
      );
      setFeedback({
        type: 'success',
        text: `Order marked as ${nextStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update order status.',
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const totalStockKg = crops.reduce((sum, c) => sum + (Number(c.quantity_kg) || 0), 0);
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const activeOrdersRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (Number(o.total_price) || 0), 0);

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
      {/* Farmer Workspace Header & Metrics */}
      <div className="flex flex-col gap-4 border-b border-[#E3E1D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#1A4D2E]">
            Farmer Workspace · {profile.village}, {profile.district}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1C241D]">
            Welcome, {profile.full_name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={loadDashboardData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('farmer_add')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4D2E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#133A22] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Crop Listing</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#525E53]">Listed Crops</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C241D]">
            {crops.length}
          </p>
        </div>
        <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#525E53]">Total Stock</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C241D]">
            {formatKg(totalStockKg)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#525E53]">Pending Orders</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309]">
            {pendingOrdersCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-4">
          <p className="text-xs font-medium text-[#525E53]">Active Order Total</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1A4D2E]">
            {formatINR(activeOrdersRevenue)}
          </p>
        </div>
      </div>

      {/* Workspace Tab Bar */}
      <div className="mt-6 flex items-center gap-1 rounded-lg bg-[#EAE7DD] p-1 w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => onTabChange('farmer_crops')}
          className={`rounded-md px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'farmer_crops'
              ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
              : 'text-[#525E53] hover:text-[#1C241D]'
          }`}
        >
          Manage Listed Crops ({crops.length})
        </button>
        <button
          type="button"
          onClick={() => onTabChange('farmer_add')}
          className={`rounded-md px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'farmer_add'
              ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
              : 'text-[#525E53] hover:text-[#1C241D]'
          }`}
        >
          Add New Crop
        </button>
        <button
          type="button"
          onClick={() => onTabChange('farmer_orders')}
          className={`rounded-md px-4 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'farmer_orders'
              ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
              : 'text-[#525E53] hover:text-[#1C241D]'
          }`}
        >
          Incoming Orders ({orders.length})
        </button>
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

      {/* TAB 1: MANAGE LISTED CROPS */}
      {activeTab === 'farmer_crops' && (
        <section className="mt-6">
          {loadingData ? (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-80 animate-pulse rounded-xl border border-[#E3E1D8] bg-[#FFFFFF]"
                />
              ))}
            </div>
          ) : crops.length === 0 ? (
            <div className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-10 text-center">
              <Package className="mx-auto h-10 w-10 text-[#6D7A6E]" aria-hidden="true" />
              <h2 className="mt-3 font-display text-xl font-semibold text-[#1C241D]">
                No crops listed yet
              </h2>
              <p className="mt-1.5 text-sm text-[#525E53]">
                Add your first harvest listing with a live camera photo or image upload so nearby buyers can order directly.
              </p>
              <button
                type="button"
                onClick={() => onTabChange('farmer_add')}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1A4D2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#133A22]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Your First Crop</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {crops.map((crop) => {
                const draftDiscount = Math.min(
                  95,
                  Math.max(0, Number(discountEdits[crop.id] ?? crop.discount_percent ?? 0) || 0)
                );
                const previewFinalPrice = getDiscountedPrice(crop.price_per_kg, draftDiscount);
                const savedFinalPrice = getDiscountedPrice(
                  crop.price_per_kg,
                  crop.discount_percent
                );
                const hasPendingDiscountChange =
                  draftDiscount !== Number(crop.discount_percent || 0);

                return (
                  <article
                    key={crop.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#E3E1D8] bg-[#FFFFFF]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#EFEDE6]">
                      <CropImage
                        src={crop.photo_url}
                        alt={crop.crop_name}
                        cropName={crop.crop_name}
                        className="h-full w-full"
                      />
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <h2 className="font-sans text-lg font-semibold text-[#1C241D]">
                            {crop.crop_name}
                          </h2>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#525E53] whitespace-nowrap">
                            {formatKg(crop.quantity_kg)} left
                          </span>
                        </div>

                        {/* Original vs Discounted Pricing */}
                        <div className="mt-3 flex flex-wrap items-baseline gap-2.5">
                          <span className="font-mono text-lg font-semibold tabular-nums text-[#1A4D2E]">
                            {formatINR(hasPendingDiscountChange ? previewFinalPrice : savedFinalPrice)}
                            <span className="text-xs font-normal text-[#525E53]">/kg</span>
                          </span>
                          {(hasPendingDiscountChange ? draftDiscount : crop.discount_percent) > 0 && (
                            <>
                              <span className="font-mono text-sm tabular-nums text-[#8B9388] line-through">
                                {formatINR(crop.price_per_kg)}/kg
                              </span>
                              <span className="text-xs font-semibold text-[#B45309]">
                                {hasPendingDiscountChange ? draftDiscount : crop.discount_percent}% off
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Discount Editor & Delete Control */}
                      <div className="mt-5 border-t border-[#ECEAE2] pt-4 space-y-3">
                        <div className="flex items-end gap-2">
                          <div className="flex-1">
                            <label
                              htmlFor={`discount-${crop.id}`}
                              className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                            >
                              Discount (%)
                            </label>
                            <div className="relative">
                              <input
                                id={`discount-${crop.id}`}
                                type="number"
                                min={0}
                                max={95}
                                step={1}
                                value={discountEdits[crop.id] ?? String(crop.discount_percent || 0)}
                                onChange={(e) =>
                                  setDiscountEdits((prev) => ({
                                    ...prev,
                                    [crop.id]: e.target.value,
                                  }))
                                }
                                className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] py-2 pl-3 pr-8 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                              />
                              <Percent
                                className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[#6D7A6E]"
                                aria-hidden="true"
                              />
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={savingDiscountId === crop.id}
                            onClick={() => handleSaveDiscount(crop)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4D2E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60 whitespace-nowrap shrink-0"
                          >
                            {savingDiscountId === crop.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Apply</span>
                          </button>
                        </div>

                        {confirmDeleteId === crop.id ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                            <span className="text-xs font-medium text-red-900">
                              Delete listing?
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs font-semibold text-[#525E53] hover:text-[#1C241D]"
                              >
                                Keep
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === crop.id}
                                onClick={() => handleDeleteCrop(crop)}
                                className="rounded bg-red-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                              >
                                {deletingId === crop.id ? 'Deleting...' : 'Delete'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(crop.id)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E3E1D8] py-2 text-xs font-semibold text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete Crop</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: ADD CROP FORM */}
      {activeTab === 'farmer_add' && (
        <section className="mt-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Form Details */}
            <form
              onSubmit={handleAddCrop}
              className="lg:col-span-7 rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-6 sm:p-8 space-y-5"
            >
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1C241D]">
                  List Fresh Harvest
                </h2>
                <p className="mt-1 text-sm text-[#525E53]">
                  Enter crop quantity and pricing per kilogram. Buyers in your district and PIN code will see this immediately.
                </p>
              </div>

              <div>
                <label
                  htmlFor="crop-name"
                  className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                >
                  Crop Name
                </label>
                <input
                  id="crop-name"
                  type="text"
                  required
                  placeholder="e.g., Organic Red Onions, Deshi Tomatoes, Sharbati Wheat"
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="crop-qty"
                    className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                  >
                    Available Quantity (kg)
                  </label>
                  <input
                    id="crop-qty"
                    type="number"
                    required
                    min={0.5}
                    step="0.5"
                    placeholder="100"
                    value={quantityKg}
                    onChange={(e) => setQuantityKg(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="crop-price"
                    className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                  >
                    Price per kg (₹)
                  </label>
                  <input
                    id="crop-price"
                    type="number"
                    required
                    min={1}
                    step="0.5"
                    placeholder="45"
                    value={pricePerKg}
                    onChange={(e) => setPricePerKg(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="crop-discount"
                    className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                  >
                    Initial Discount (%)
                  </label>
                  <input
                    id="crop-discount"
                    type="number"
                    min={0}
                    max={95}
                    step={1}
                    placeholder="0"
                    value={initialDiscount}
                    onChange={(e) => setInitialDiscount(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                  />
                </div>
              </div>

              {Number(pricePerKg) > 0 && (
                <div className="rounded-lg border border-[#E3E1D8] bg-[#F8F7F3] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-[#525E53]">Listing Price Preview</span>
                  <div className="flex items-baseline gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-[#1A4D2E]">
                      {formatINR(
                        getDiscountedPrice(Number(pricePerKg), Number(initialDiscount) || 0)
                      )}
                      /kg
                    </span>
                    {Number(initialDiscount) > 0 && (
                      <span className="text-xs text-[#8B9388] line-through">
                        {formatINR(Number(pricePerKg))}/kg
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => onTabChange('farmer_crops')}
                  className="rounded-lg border border-[#D4D1C5] px-4 py-2.5 text-sm font-semibold text-[#525E53] hover:bg-[#F3F1EA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCrop}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1A4D2E] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60"
                >
                  {submittingCrop ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Uploading & Publishing...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Publish Crop Listing</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Camera & Photo Upload Panel */}
            <div className="lg:col-span-5 rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div>
                <h3 className="font-sans text-base font-semibold text-[#1C241D]">
                  Crop Photograph
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#525E53]">
                  Capture a live photo using your camera or upload an image from your device. Stored securely in <span className="font-mono">crop-photos</span>.
                </p>

                {/* Preview / Live Camera Frame */}
                <div className="mt-4 aspect-[4/3] w-full overflow-hidden rounded-lg border border-[#E3E1D8] bg-[#F3F1EA] relative flex items-center justify-center">
                  {webcamActive ? (
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="h-full w-full object-cover"
                    />
                  ) : previewUrl ? (
                    <>
                      <img
                        src={previewUrl}
                        alt="Selected crop preview"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={clearSelectedPhoto}
                        aria-label="Remove selected photo"
                        className="absolute right-2.5 top-2.5 rounded-lg bg-black/70 p-1.5 text-white hover:bg-black/85"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <div className="p-6 text-center text-[#6D7A6E]">
                      <Camera className="mx-auto h-9 w-9 opacity-70" aria-hidden="true" />
                      <p className="mt-2 text-xs font-medium">
                        No crop photo selected yet
                      </p>
                    </div>
                  )}
                </div>

                <canvas ref={canvasRef} className="hidden" />

                {webcamError && (
                  <p className="mt-2.5 text-xs text-red-700">{webcamError}</p>
                )}
              </div>

              {/* Camera & Upload Controls */}
              <div className="space-y-2.5">
                {webcamActive ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={captureFromWebcam}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#133A22]"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>Capture Frame</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopWebcam}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4D1C5] px-4 py-2.5 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Stop Camera</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={startWebcam}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#1A4D2E] bg-[#1A4D2E]/5 px-4 py-2.5 text-xs font-semibold text-[#1A4D2E] transition-colors hover:bg-[#1A4D2E]/10"
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                      <span>Live Webcam Preview</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2.5">
                      {/* Mobile rear camera capture input */}
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2.5 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA]">
                        <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Take Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>

                      {/* Standard file upload */}
                      <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2.5 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA]">
                        <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Upload File</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: INCOMING ORDERS */}
      {activeTab === 'farmer_orders' && (
        <section className="mt-6">
          {loadingData ? (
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
                No incoming orders yet
              </h2>
              <p className="mt-1.5 text-sm text-[#525E53]">
                Orders placed by local buyers for your crops will appear here with buyer contact and delivery details.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const buyerName = order.buyer?.full_name || 'Buyer';
                const buyerPhone = order.buyer?.phone || '';
                const buyerLocation = [
                  order.buyer?.village,
                  order.buyer?.district,
                  order.buyer?.pincode,
                ]
                  .filter(Boolean)
                  .join(', ');

                return (
                  <article
                    key={order.id}
                    className="rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-5 sm:p-6"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-3">
                          <h2 className="font-sans text-base font-semibold text-[#1C241D]">
                            {order.crop?.crop_name || 'Crop Order'}
                          </h2>
                          <span className="text-xs text-[#525E53]">·</span>
                          <span className="font-mono text-sm font-semibold tabular-nums text-[#1A4D2E]">
                            {formatKg(order.quantity_kg)}
                          </span>
                          <StatusBadge status={order.status} />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#525E53]">
                          <span>
                            Buyer: <strong className="font-semibold text-[#1C241D]">{buyerName}</strong>
                          </span>
                          {buyerPhone && (
                            <span className="font-mono text-xs tabular-nums">
                              {buyerPhone}
                            </span>
                          )}
                          {buyerLocation && <span className="text-xs">{buyerLocation}</span>}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525E53]">
                          <span>
                            Delivery:{' '}
                            <strong className="font-semibold text-[#1C241D]">
                              {order.delivery_type === 'pickup'
                                ? 'Self Pickup by Buyer'
                                : 'Delivery by Farmer'}
                            </strong>
                          </span>
                          {order.delivery_type === 'farmer_delivery' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Distance: {order.distance_km} km
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                Delivery Fee: {formatINR(order.delivery_charge)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-t border-[#ECEAE2] pt-4 lg:border-t-0 lg:pt-0">
                        <div className="lg:text-right">
                          <span className="block text-xs text-[#525E53]">Total Amount</span>
                          <span className="font-mono text-xl font-semibold tabular-nums text-[#1A4D2E]">
                            {formatINR(order.total_price)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {buyerPhone && (
                            <>
                              <a
                                href={`tel:${formatPhoneForTel(buyerPhone)}`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D1C5] px-3 py-2 text-xs font-semibold text-[#1C241D] hover:bg-[#F3F1EA] whitespace-nowrap"
                              >
                                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Call</span>
                              </a>
                              <a
                                href={`https://wa.me/${formatPhoneForWhatsApp(buyerPhone)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1A4D2E]/30 px-3 py-2 text-xs font-semibold text-[#1A4D2E] hover:bg-[#1A4D2E]/8 whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>WhatsApp</span>
                              </a>
                            </>
                          )}

                          {order.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() => handleOrderStatus(order.id, 'confirmed')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A4D2E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#133A22] disabled:opacity-60 whitespace-nowrap"
                              >
                                {updatingOrderId === order.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>Confirm</span>
                              </button>
                              <button
                                type="button"
                                disabled={updatingOrderId === order.id}
                                onClick={() => handleOrderStatus(order.id, 'cancelled')}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 whitespace-nowrap"
                              >
                                <span>Decline</span>
                              </button>
                            </>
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
    </main>
  );
}
