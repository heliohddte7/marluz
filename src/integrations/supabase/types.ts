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
      commerce_settings: {
        Row: {
          created_at: string
          id: boolean
          production_orders_enabled: boolean
          reservation_minutes: number
          review_hold_hours: number
          test_orders_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          production_orders_enabled?: boolean
          reservation_minutes?: number
          review_hold_hours?: number
          test_orders_enabled?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: boolean
          production_orders_enabled?: boolean
          reservation_minutes?: number
          review_hold_hours?: number
          test_orders_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          email: string
          environment: Database["public"]["Enums"]["order_environment"]
          full_name: string
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          environment: Database["public"]["Enums"]["order_environment"]
          full_name: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          environment?: Database["public"]["Enums"]["order_environment"]
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      order_access_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          order_id: string
          revoked_at: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          revoked_at?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          revoked_at?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_access_tokens_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          color_snapshot: string | null
          created_at: string
          id: string
          line_total_cents: number
          order_id: string
          price_source: string
          product_id: string
          product_name_snapshot: string
          quantity: number
          size_snapshot: string | null
          sku_snapshot: string
          unit_price_cents: number
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          color_snapshot?: string | null
          created_at?: string
          id?: string
          line_total_cents: number
          order_id: string
          price_source: string
          product_id: string
          product_name_snapshot: string
          quantity: number
          size_snapshot?: string | null
          sku_snapshot: string
          unit_price_cents: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          color_snapshot?: string | null
          created_at?: string
          id?: string
          line_total_cents?: number
          order_id?: string
          price_source?: string
          product_id?: string
          product_name_snapshot?: string
          quantity?: number
          size_snapshot?: string | null
          sku_snapshot?: string
          unit_price_cents?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_job_runs: {
        Row: {
          created_at: string
          error_summary: string | null
          failed: number
          finished_at: string | null
          id: string
          processed: number
          started_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_summary?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          processed?: number
          started_at?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_summary?: string | null
          failed?: number
          finished_at?: string | null
          id?: string
          processed?: number
          started_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          actor_type: Database["public"]["Enums"]["order_actor_type"]
          created_at: string
          from_payment_status:
            | Database["public"]["Enums"]["order_payment_status"]
            | null
          from_status: Database["public"]["Enums"]["order_status"] | null
          id: string
          notes: string | null
          operation_id: string
          order_id: string
          reason: string | null
          to_payment_status: Database["public"]["Enums"]["order_payment_status"]
          to_status: Database["public"]["Enums"]["order_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_type: Database["public"]["Enums"]["order_actor_type"]
          created_at?: string
          from_payment_status?:
            | Database["public"]["Enums"]["order_payment_status"]
            | null
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: string
          notes?: string | null
          operation_id: string
          order_id: string
          reason?: string | null
          to_payment_status: Database["public"]["Enums"]["order_payment_status"]
          to_status: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: Database["public"]["Enums"]["order_actor_type"]
          created_at?: string
          from_payment_status?:
            | Database["public"]["Enums"]["order_payment_status"]
            | null
          from_status?: Database["public"]["Enums"]["order_status"] | null
          id?: string
          notes?: string | null
          operation_id?: string
          order_id?: string
          reason?: string | null
          to_payment_status?: Database["public"]["Enums"]["order_payment_status"]
          to_status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_transitions: {
        Row: {
          actor_type: Database["public"]["Enums"]["order_actor_type"]
          created_at: string
          from_payment_status: Database["public"]["Enums"]["order_payment_status"]
          from_status: Database["public"]["Enums"]["order_status"]
          id: string
          is_active: boolean
          stock_effect: string
          to_payment_status: Database["public"]["Enums"]["order_payment_status"]
          to_status: Database["public"]["Enums"]["order_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_type: Database["public"]["Enums"]["order_actor_type"]
          created_at?: string
          from_payment_status: Database["public"]["Enums"]["order_payment_status"]
          from_status: Database["public"]["Enums"]["order_status"]
          id?: string
          is_active?: boolean
          stock_effect: string
          to_payment_status: Database["public"]["Enums"]["order_payment_status"]
          to_status: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Update: {
          actor_type?: Database["public"]["Enums"]["order_actor_type"]
          created_at?: string
          from_payment_status?: Database["public"]["Enums"]["order_payment_status"]
          from_status?: Database["public"]["Enums"]["order_status"]
          id?: string
          is_active?: boolean
          stock_effect?: string
          to_payment_status?: Database["public"]["Enums"]["order_payment_status"]
          to_status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          address_snapshot: Json | null
          created_at: string
          created_by: string | null
          currency: string
          customer_id: string
          discount_cents: number
          environment: Database["public"]["Enums"]["order_environment"]
          id: string
          operation_id: string
          payment_snapshot: Json | null
          payment_status: Database["public"]["Enums"]["order_payment_status"]
          public_code: string
          request_fingerprint: string
          reservation_expires_at: string | null
          review_deadline_at: string | null
          shipping_cents: number | null
          shipping_snapshot: Json | null
          status: Database["public"]["Enums"]["order_status"]
          subtotal_cents: number
          total_cents: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_snapshot?: Json | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id: string
          discount_cents?: number
          environment: Database["public"]["Enums"]["order_environment"]
          id?: string
          operation_id: string
          payment_snapshot?: Json | null
          payment_status?: Database["public"]["Enums"]["order_payment_status"]
          public_code: string
          request_fingerprint: string
          reservation_expires_at?: string | null
          review_deadline_at?: string | null
          shipping_cents?: number | null
          shipping_snapshot?: Json | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents: number
          total_cents?: number | null
          updated_at?: string
        }
        Update: {
          address_snapshot?: Json | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id?: string
          discount_cents?: number
          environment?: Database["public"]["Enums"]["order_environment"]
          id?: string
          operation_id?: string
          payment_snapshot?: Json | null
          payment_status?: Database["public"]["Enums"]["order_payment_status"]
          public_code?: string
          request_fingerprint?: string
          reservation_expires_at?: string | null
          review_deadline_at?: string | null
          shipping_cents?: number | null
          shipping_snapshot?: Json | null
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_cents?: number
          total_cents?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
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
          is_test: boolean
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
          is_test?: boolean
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
          is_test?: boolean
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
          previous_reserved: number
          previous_stock: number
          product_id: string
          product_name_snapshot: string
          quantity_delta: number
          reason: string
          reference_id?: string | null
          reference_type?: string | null
          request_fingerprint: string
          reserved_delta?: number
          resulting_reserved: number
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
      stock_reservations: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          order_id: string
          quantity: number
          status: Database["public"]["Enums"]["stock_reservation_status"]
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          quantity: number
          status?: Database["public"]["Enums"]["stock_reservation_status"]
          updated_at?: string
          variant_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          quantity?: number
          status?: Database["public"]["Enums"]["stock_reservation_status"]
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_variant_id_fkey"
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
      _expire_due_orders_core: {
        Args: {
          p_environment?: Database["public"]["Enums"]["order_environment"]
          p_limit: number
        }
        Returns: string
      }
      _order_cancel: {
        Args: { p_actor: string; p_operation_id: string; p_order_id: string }
        Returns: string
      }
      _order_confirm_sale: {
        Args: { p_actor: string; p_operation_id: string; p_order_id: string }
        Returns: string
      }
      _order_create_production: {
        Args: { p_actor: string; p_operation_id: string; p_payload: Json }
        Returns: string
      }
      _order_create_test: {
        Args: { p_actor: string; p_operation_id: string; p_payload: Json }
        Returns: string
      }
      _order_effect_operation_id: {
        Args: { p_effect: string; p_order_id: string; p_variant_id: string }
        Returns: string
      }
      _order_expire: {
        Args: {
          p_environment: Database["public"]["Enums"]["order_environment"]
          p_operation_id: string
          p_order_id: string
        }
        Returns: string
      }
      _order_flag_review: {
        Args: { p_actor: string; p_operation_id: string; p_order_id: string }
        Returns: string
      }
      _order_insert_core: {
        Args: {
          p_actor: string
          p_environment: Database["public"]["Enums"]["order_environment"]
          p_operation_id: string
          p_payload: Json
        }
        Returns: string
      }
      _order_resolve_review: {
        Args: { p_actor: string; p_operation_id: string; p_order_id: string }
        Returns: string
      }
      _order_transition: {
        Args: {
          p_actor_id: string
          p_actor_type: Database["public"]["Enums"]["order_actor_type"]
          p_expected_environment?: Database["public"]["Enums"]["order_environment"]
          p_notes: string
          p_operation_id: string
          p_order_id: string
          p_reason: string
          p_to_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: string
      }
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
      admin_expire_due_test_orders: {
        Args: { p_limit?: number }
        Returns: string
      }
      admin_list_actors: {
        Args: { _ids: string[] }
        Returns: {
          label: string
          user_id: string
        }[]
      }
      admin_order_cancel_test: {
        Args: { p_operation_id: string; p_order_id: string }
        Returns: string
      }
      admin_order_create_test: {
        Args: { p_operation_id: string; p_payload: Json }
        Returns: string
      }
      admin_order_flag_review_test: {
        Args: { p_operation_id: string; p_order_id: string }
        Returns: string
      }
      admin_order_resolve_review_test: {
        Args: { p_operation_id: string; p_order_id: string }
        Returns: string
      }
      admin_save_product: { Args: { payload: Json }; Returns: string }
      admin_set_test_orders_enabled: {
        Args: { p_enabled: boolean }
        Returns: boolean
      }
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
      expire_due_orders: { Args: { p_limit?: number }; Returns: string }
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
      order_actor_type: "admin" | "system" | "provider"
      order_environment: "test" | "production"
      order_payment_status:
        | "not_started"
        | "pending"
        | "approved"
        | "declined"
        | "expired"
        | "refund_pending"
        | "partially_refunded"
        | "refunded"
      order_status:
        | "pending_payment"
        | "paid"
        | "preparing"
        | "shipped"
        | "delivered"
        | "canceled"
        | "expired"
        | "needs_review"
      product_status: "draft" | "active" | "archived"
      stock_movement_type:
        | "opening_balance"
        | "entry"
        | "exit"
        | "adjustment"
        | "reservation"
        | "reservation_release"
        | "sale"
      stock_reservation_status: "active" | "released" | "consumed" | "expired"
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
      order_actor_type: ["admin", "system", "provider"],
      order_environment: ["test", "production"],
      order_payment_status: [
        "not_started",
        "pending",
        "approved",
        "declined",
        "expired",
        "refund_pending",
        "partially_refunded",
        "refunded",
      ],
      order_status: [
        "pending_payment",
        "paid",
        "preparing",
        "shipped",
        "delivered",
        "canceled",
        "expired",
        "needs_review",
      ],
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
      stock_reservation_status: ["active", "released", "consumed", "expired"],
    },
  },
} as const
