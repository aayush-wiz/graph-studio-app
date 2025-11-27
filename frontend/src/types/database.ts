export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      graphs: {
        Row: {
          id: string
          user_id: string
          title: string
          description: string | null
          chart_type: string
          model: string
          prompt: string
          payload: Json
          animation_config: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          description?: string | null
          chart_type: string
          model: string
          prompt: string
          payload: Json
          animation_config?: Json | null
        }
        Update: Partial<Database['public']['Tables']['graphs']['Insert']>
      }
      animation_presets: {
        Row: {
          id: string
          user_id: string | null
          name: string
          description: string
          category: string
          properties: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          name: string
          description: string
          category: string
          properties: Json
        }
        Update: Partial<Database['public']['Tables']['animation_presets']['Insert']>
      }
      sessions: {
        Row: {
          id: string
          user_id: string
          model: string | null
          operation: string
          prompt: string | null
          graph_id: string | null
          metadata: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          model?: string | null
          operation: string
          prompt?: string | null
          graph_id?: string | null
          metadata?: Json | null
        }
        Update: Partial<Database['public']['Tables']['sessions']['Insert']>
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
