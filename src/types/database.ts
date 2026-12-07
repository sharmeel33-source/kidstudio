export interface Profile {
  id: string
  full_name: string | null
  business_name: string | null
  created_at: string
}

export interface Fabric {
  id: string
  user_id: string
  name: string
  storage_path: string
  repeat_width_cm: number | null
  repeat_height_cm: number | null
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

export interface Design {
  id: string
  user_id: string
  name: string
  garment_type: string
  fabric_id: string | null
  status: 'draft' | 'approved'
  created_at: string
  updated_at: string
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
