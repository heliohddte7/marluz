export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          created_at: string
          display_name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt_text: string
          created_at: string
          display_order: number
          id: string
          is_primary: boolean
          product_id: string
          storage_path: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string
          created_at?: string
          display_order?: number
          id?: string
          is_primary?: boolean
          product_id: string
          storage_path: string
          variant_id?: string | null
        }
        Update: {
          alt_text?: string
          created_at?: string
          display_order?: number
          id?: string
          is_primary?: boolean
          product_id?: string
          storage_path?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color_hex: string | null
          color_name: string | null
          created_at: string
          id: string
          is_active: boolean
          min_stock: number | null
          physical_stock: number
          price_override: number | null
          product_id: string
          reserved_stock: number
          size: string | null
          sku: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_hex?: string | null
          color_name?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          min_stock?: number | null
          physical_stock?: number
          price_override?: number | null
          product_id: string
          reserved_stock?: number
          size?: string | null
          sku: string
          updated_at?: string
        }
        Update: {
          color_hex?: string | null
          color_name?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          min_stock?: number | null
          physical_stock?: number
          price_override?: number | null
          product_id?: string
          reserved_stock?: number
          size?: string | null
          sku?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          brand: string | null
          category_id: string
          created_at: string
          default_min_stock: number
          description: string
          featured: boolean
          id: string
          name: string
          regular_price: number
          sale_price: number | null
          sku_base: string | null
          slug: string
          status: Database["public"]["Enums"]["product_status"]
          track_inventory: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          category_id: string
          created_at?: string
          default_min_stock?: number
          description?: string
          featured?: boolean
          id?: string
          name: string
          regular_price: number
          sale_price?: number | null
          sku_base?: string | null
          slug: string
          status?: Database["public"]["Enums"]["product_status"]
          track_inventory?: boolean
          updated_at?: string
        }
        Update: {
          brand?: string | null
          category_id?: string
          created_at?: string
          default_min_stock?: number
          description?: string
          featured?: boolean
          id?: string
          name?: string
          regular_price?: number
          sale_price?: number | null
          sku_base?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["product_status"]
          track_inventory?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          color_snapshot: string | null
          created_at: string
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          operation_id: string
          performed_by: string | null
          previous_reserved: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id: string | null
          reference_type: string | null
          request_fingerprint: string
          reserved_delta: number
          resulting_reserved: number
          resulting_stock: number
          size_snapshot: string | null
          sku_snapshot: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          color_snapshot?: string | null
          created_at?: string
          id?: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          operation_id: string
          performed_by?: string | null
          previous_reserved?: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id?: string | null
          reference_type?: string | null
          request_fingerprint: string
          reserved_delta?: number
          resulting_reserved?: number
          resulting_stock: number
          size_snapshot?: string | null
          sku_snapshot: string
          variant_id: string
        }
        Update: {
          color_snapshot?: string | null
          created_at?: string
          id?: string
          movement_type?: Database["public"]["Enums"]["stock_movement_type"]
          notes?: string | null
          operation_id?: string
          performed_by?: string | null
          previous_reserved?: number
          previous_stock?: number
          product_id?: string
          product_name_snapshot?: string
          quantity_delta?: number
          reason?: string
          reference_id?: string | null
          reference_type?: string | null
          request_fingerprint?: string
          reserved_delta?: number
          resulting_reserved?: number
          resulting_stock?: number
          size_snapshot?: string | null
          sku_snapshot?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _stock_apply: {
        Args: {
          p_actor: string
          p_notes: string
          p_operation_id: string
          p_quantity: number
          p_reason: string
          p_reference_id?: string
          p_reference_type?: string
          p_type: Database["public"]["Enums"]["stock_movement_type"]
          p_variant_id: string
        }
        Returns: {
          color_snapshot: string | null
          created_at: string
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          operation_id: string
          performed_by: string | null
          previous_reserved: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id: string | null
          reference_type: string | null
          request_fingerprint: string
          reserved_delta: number
          resulting_reserved: number
          resulting_stock: number
          size_snapshot: string | null
          sku_snapshot: string
          variant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _stock_record_opening: {
        Args: {
          p_initial_stock: number
          p_product_id: string
          p_variant_id: string
        }
        Returns: {
          color_snapshot: string | null
          created_at: string
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          operation_id: string
          performed_by: string | null
          previous_reserved: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id: string | null
          reference_type: string | null
          request_fingerprint: string
          reserved_delta: number
          resulting_reserved: number
          resulting_stock: number
          size_snapshot: string | null
          sku_snapshot: string
          variant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_list_actors: {
        Args: { _ids: string[] }
        Returns: {
          label: string
          user_id: string
        }[]
      }
      admin_save_product: { Args: { payload: Json }; Returns: string }
      admin_stock_move: {
        Args: {
          p_notes?: string
          p_operation_id: string
          p_quantity: number
          p_reason: string
          p_type: Database["public"]["Enums"]["stock_movement_type"]
          p_variant_id: string
        }
        Returns: {
          color_snapshot: string | null
          created_at: string
          id: string
          movement_type: Database["public"]["Enums"]["stock_movement_type"]
          notes: string | null
          operation_id: string
          performed_by: string | null
          previous_reserved: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id: string | null
          reference_type: string | null
          request_fingerprint: string
          reserved_delta: number
          resulting_reserved: number
          resulting_stock: number
          size_snapshot: string | null
          sku_snapshot: string
          variant_id: string
        }
        SetofOptions: {
          from: "*"
          to: "stock_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_product_public: { Args: { _product_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin"
      product_status: "draft" | "active" | "archived"
      stock_movement_type:
        | "opening_balance"
        | "entry"
        | "exit"
        | "adjustment"
        | "reservation"
        | "reservation_release"
        | "sale"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
      product_status: ["draft", "active", "archived"],
      stock_movement_type: [
        "opening_balance",
        "entry",
        "exit",
        "adjustment",
        "reservation",
        "reservation_release",
        "sale",
      ],
    },
  },
} as const
