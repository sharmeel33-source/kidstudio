export interface Profile {
  id: string
  full_name: string | null
  business_name: string | null
  /** shown in product descriptions and tech packs; null = leave it out */
  brand_name: string | null
  created_at: string
}

export interface Fabric {
  id: string
  user_id: string
  name: string
  storage_path: string
  repeat_width_cm: number | null
  repeat_height_cm: number | null
  original_path: string | null
  edit_settings: unknown
  is_plain: boolean
  repeats_x: number | null
  repeats_y: number | null
  crop_width_cm: number | null
  crop_height_cm: number | null
  label_path: string | null
  sort_ref_no: string | null
  fabric_width: string | null
  gsm: string | null
  yarn_count: string | null
  composition: string | null
  supplier: string | null
  /** how the pattern looks, from the AI ("small navy gingham check"); reset when the picture changes */
  pattern_description: string | null
  created_at: string
  updated_at: string
}

export interface Logo {
  id: string
  user_id: string
  name: string
  original_path: string
  processed_path: string | null
  created_at: string
}

export interface FabricWithUrl extends Fabric {
  imageUrl: string | null
}

export interface LogoWithUrl extends Logo {
  originalUrl: string | null
  processedUrl: string | null
}

// Supabase-js v2 requires this exact shape for the Database generic
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Omit<Profile, 'created_at'>
        Update: Partial<Omit<Profile, 'id'>>
        Relationships: []
      }
      fabrics: {
        Row: Fabric
        Insert: Omit<Fabric, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Fabric, 'id' | 'user_id'>>
        Relationships: []
      }
      logos: {
        Row: Logo
        Insert: Omit<Logo, 'id' | 'created_at'>
        Update: Partial<Omit<Logo, 'id' | 'user_id'>>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
