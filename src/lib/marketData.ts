import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Crop,
  CropWithFarmer,
  DeliveryType,
  Order,
  OrderStatus,
  OrderWithDetails,
  Profile,
} from '../types/database';

async function fetchProfilesMap(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Map<string, Profile>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, Profile>();
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role, phone, village, district, state, pincode')
    .in('id', uniqueIds);

  if (error) {
    throw error;
  }

  for (const row of (data || []) as Profile[]) {
    map.set(row.id, row);
  }
  return map;
}

async function fetchCropsMap(
  supabase: SupabaseClient,
  ids: string[]
): Promise<Map<string, Crop>> {
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  const map = new Map<string, Crop>();
  if (uniqueIds.length === 0) return map;

  const { data, error } = await supabase
    .from('crops')
    .select('id, farmer_id, crop_name, photo_url, quantity_kg, price_per_kg, discount_percent')
    .in('id', uniqueIds);

  if (error) {
    throw error;
  }

  for (const row of (data || []) as Crop[]) {
    map.set(row.id, row);
  }
  return map;
}

export async function fetchMarketplaceCrops(
  supabase: SupabaseClient
): Promise<CropWithFarmer[]> {
  const { data: cropsData, error: cropsError } = await supabase
    .from('crops')
    .select('id, farmer_id, crop_name, photo_url, quantity_kg, price_per_kg, discount_percent')
    .gt('quantity_kg', 0)
    .order('id', { ascending: false });

  if (cropsError) {
    throw cropsError;
  }

  const crops = (cropsData || []) as Crop[];
  const farmerIds = crops.map((c) => c.farmer_id);
  const profilesMap = await fetchProfilesMap(supabase, farmerIds);

  return crops.map((crop) => ({
    ...crop,
    farmer: profilesMap.get(crop.farmer_id) || null,
  }));
}

export async function fetchFarmerCrops(
  supabase: SupabaseClient,
  farmerId: string
): Promise<Crop[]> {
  const { data, error } = await supabase
    .from('crops')
    .select('id, farmer_id, crop_name, photo_url, quantity_kg, price_per_kg, discount_percent')
    .eq('farmer_id', farmerId)
    .order('id', { ascending: false });

  if (error) {
    throw error;
  }

  return (data || []) as Crop[];
}

export async function fetchOrdersForFarmer(
  supabase: SupabaseClient,
  farmerId: string
): Promise<OrderWithDetails[]> {
  const { data: ordersData, error: ordersError } = await supabase
    .from('orders')
    .select('id, crop_id, buyer_id, farmer_id, quantity_kg, delivery_type, distance_km, delivery_charge, total_price, status')
    .eq('farmer_id', farmerId)
    .order('id', { ascending: false });

  if (ordersError) {
    throw ordersError;
  }

  const orders = (ordersData || []) as Order[];
  const [profilesMap, cropsMap] = await Promise.all([
    fetchProfilesMap(
      supabase,
      orders.flatMap((o) => [o.buyer_id, o.farmer_id])
    ),
    fetchCropsMap(
      supabase,
      orders.map((o) => o.crop_id)
    ),
  ]);

  return orders.map((order) => ({
    ...order,
    crop: cropsMap.get(order.crop_id) || null,
    buyer: profilesMap.get(order.buyer_id) || null,
    farmer: profilesMap.get(order.farmer_id) || null,
  }));
}

export async function fetchOrdersForBuyer(
  supabase: SupabaseClient,
  buyerId: string
): Promise<OrderWithDetails[]> {
  const { data: ordersData, error: ordersError } = await supabase
    .from('orders')
    .select('id, crop_id, buyer_id, farmer_id, quantity_kg, delivery_type, distance_km, delivery_charge, total_price, status')
    .eq('buyer_id', buyerId)
    .order('id', { ascending: false });

  if (ordersError) {
    throw ordersError;
  }

  const orders = (ordersData || []) as Order[];
  const [profilesMap, cropsMap] = await Promise.all([
    fetchProfilesMap(
      supabase,
      orders.flatMap((o) => [o.buyer_id, o.farmer_id])
    ),
    fetchCropsMap(
      supabase,
      orders.map((o) => o.crop_id)
    ),
  ]);

  return orders.map((order) => ({
    ...order,
    crop: cropsMap.get(order.crop_id) || null,
    buyer: profilesMap.get(order.buyer_id) || null,
    farmer: profilesMap.get(order.farmer_id) || null,
  }));
}

export async function uploadCropPhoto(
  supabase: SupabaseClient,
  farmerId: string,
  file: File
): Promise<string> {
  const rawExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'jpg';
  const filePath = `${farmerId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

  const { error: uploadError } = await supabase.storage
    .from('crop-photos')
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'image/jpeg',
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from('crop-photos').getPublicUrl(filePath);
  return data.publicUrl;
}

export async function createCropListing(
  supabase: SupabaseClient,
  payload: {
    farmer_id: string;
    crop_name: string;
    photo_url: string | null;
    quantity_kg: number;
    price_per_kg: number;
    discount_percent: number;
  }
): Promise<Crop> {
  const { data, error } = await supabase
    .from('crops')
    .insert(payload)
    .select('id, farmer_id, crop_name, photo_url, quantity_kg, price_per_kg, discount_percent')
    .single();

  if (error) {
    throw error;
  }

  return data as Crop;
}

export async function updateCropDiscount(
  supabase: SupabaseClient,
  cropId: string,
  discountPercent: number
): Promise<void> {
  const { error } = await supabase
    .from('crops')
    .update({ discount_percent: discountPercent })
    .eq('id', cropId);

  if (error) {
    throw error;
  }
}

export async function deleteCropListing(
  supabase: SupabaseClient,
  cropId: string
): Promise<void> {
  const { error } = await supabase.from('crops').delete().eq('id', cropId);
  if (error) {
    throw error;
  }
}

export async function placeCropOrder(
  supabase: SupabaseClient,
  payload: {
    crop: Crop;
    buyer_id: string;
    quantity_kg: number;
    delivery_type: DeliveryType;
    distance_km: number;
    delivery_charge: number;
    total_price: number;
  }
): Promise<Order> {
  const { data, error } = await supabase
    .from('orders')
    .insert({
      crop_id: payload.crop.id,
      buyer_id: payload.buyer_id,
      farmer_id: payload.crop.farmer_id,
      quantity_kg: payload.quantity_kg,
      delivery_type: payload.delivery_type,
      distance_km: payload.distance_km,
      delivery_charge: payload.delivery_charge,
      total_price: payload.total_price,
      status: 'pending' as OrderStatus,
    })
    .select('id, crop_id, buyer_id, farmer_id, quantity_kg, delivery_type, distance_km, delivery_charge, total_price, status')
    .single();

  if (error) {
    throw error;
  }

  // Attempt stock decrement if permitted by database RLS; non-fatal if farmer-only UPDATE policy is active
  const remainingKg = Math.max(0, Number(payload.crop.quantity_kg) - Number(payload.quantity_kg));
  await supabase
    .from('crops')
    .update({ quantity_kg: remainingKg })
    .eq('id', payload.crop.id);

  return data as Order;
}

export async function updateOrderStatus(
  supabase: SupabaseClient,
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ status })
    .eq('id', orderId);

  if (error) {
    throw error;
  }
}
