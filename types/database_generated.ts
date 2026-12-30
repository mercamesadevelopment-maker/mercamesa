export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      account_deletion_requests: {
        Row: {
          buyer_email: string | null
          buyer_id: string
          buyer_name: string | null
          buyer_phone: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          credit_amount: number | null
          deleted_at: string | null
          id: string
          origin: string
          paid_at: string | null
          paid_by: string | null
          reference: string | null
          requested_at: string
          requested_by: string | null
          status: string
        }
        Insert: {
          buyer_email?: string | null
          buyer_id: string
          buyer_name?: string | null
          buyer_phone?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          credit_amount?: number | null
          deleted_at?: string | null
          id?: string
          origin: string
          paid_at?: string | null
          paid_by?: string | null
          reference?: string | null
          requested_at?: string
          requested_by?: string | null
          status?: string
        }
        Update: {
          buyer_email?: string | null
          buyer_id?: string
          buyer_name?: string | null
          buyer_phone?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          credit_amount?: number | null
          deleted_at?: string | null
          id?: string
          origin?: string
          paid_at?: string | null
          paid_by?: string | null
          reference?: string | null
          requested_at?: string
          requested_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_deletion_requests_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_deletion_requests_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_deletion_requests_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_deletion_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      account_inactivity_notices: {
        Row: {
          closes_at: string
          notified_at: string
          user_id: string
        }
        Insert: {
          closes_at: string
          notified_at?: string
          user_id: string
        }
        Update: {
          closes_at?: string
          notified_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_inactivity_notices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      actions: {
        Row: {
          id: string
          label: string
          name: string
        }
        Insert: {
          id?: string
          label: string
          name: string
        }
        Update: {
          id?: string
          label?: string
          name?: string
        }
        Relationships: []
      }
      address_change_settings_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          notes: string | null
          window_minutes: number
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          window_minutes: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          window_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "address_change_settings_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_login_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          max_attempts: number
          request_ip: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_user_actions: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          request_ip: string | null
          target_user_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          request_ip?: string | null
          target_user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          request_ip?: string | null
          target_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_user_actions_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_user_actions_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_beneficiary_file_items: {
        Row: {
          action: string
          bank_account_id: string
          file_id: string
        }
        Insert: {
          action: string
          bank_account_id: string
          file_id: string
        }
        Update: {
          action?: string
          bank_account_id?: string
          file_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_beneficiary_file_items_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "store_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_beneficiary_file_items_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "bank_beneficiary_files"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_beneficiary_files: {
        Row: {
          confirmed_at: string | null
          confirmed_by: string | null
          consecutive: number
          created_at: string
          created_by: string | null
          file_name: string
          file_path: string
          id: string
          status: string
        }
        Insert: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          consecutive?: never
          created_at?: string
          created_by?: string | null
          file_name: string
          file_path: string
          id?: string
          status?: string
        }
        Update: {
          confirmed_at?: string | null
          confirmed_by?: string | null
          consecutive?: never
          created_at?: string
          created_by?: string | null
          file_name?: string
          file_path?: string
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_beneficiary_files_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_beneficiary_files_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      banks: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          name: string
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          name: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      buyer_credit_movements: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          notes: string | null
          order_id: string | null
          refund_id: string | null
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          notes?: string | null
          order_id?: string | null
          refund_id?: string | null
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          notes?: string | null
          order_id?: string | null
          refund_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_credit_movements_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_credit_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_credit_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "buyer_credit_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "buyer_credit_movements_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "order_refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      buyer_payment_methods: {
        Row: {
          brand: string | null
          buyer_id: string
          created_at: string
          exp: string | null
          id: string
          is_default: boolean
          label: string
          last4: string | null
          type: string
          updated_at: string
          zonapagos_cliente_id: string | null
          zonapagos_token: string | null
        }
        Insert: {
          brand?: string | null
          buyer_id: string
          created_at?: string
          exp?: string | null
          id?: string
          is_default?: boolean
          label: string
          last4?: string | null
          type?: string
          updated_at?: string
          zonapagos_cliente_id?: string | null
          zonapagos_token?: string | null
        }
        Update: {
          brand?: string | null
          buyer_id?: string
          created_at?: string
          exp?: string | null
          id?: string
          is_default?: boolean
          label?: string
          last4?: string | null
          type?: string
          updated_at?: string
          zonapagos_cliente_id?: string | null
          zonapagos_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyer_payment_methods_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cart_items: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          notes: string | null
          offer_id: string | null
          order_id: string | null
          quantity: number
          status: Database["public"]["Enums"]["cart_item_status"]
          store_product_id: string
          updated_at: string
        }
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          notes?: string | null
          offer_id?: string | null
          order_id?: string | null
          quantity: number
          status?: Database["public"]["Enums"]["cart_item_status"]
          store_product_id: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          offer_id?: string | null
          order_id?: string | null
          quantity?: number
          status?: Database["public"]["Enums"]["cart_item_status"]
          store_product_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "store_offers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "cart_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_products: {
        Row: {
          category_id: string | null
          created_at: string
          created_by: string | null
          dane_unit_code: string | null
          dane_unit_name: string | null
          default_unit_id: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_ancestral_food: boolean
          is_medicinal_plant: boolean
          is_non_food: boolean
          iva_rate: number
          name: string
          owner_group_id: string | null
          proposed_by_store_id: string | null
          review_status: string
          search_phonetic: string | null
          search_text: string | null
          siigo_id: string
          siigo_synced_at: string | null
          slug: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          dane_unit_code?: string | null
          dane_unit_name?: string | null
          default_unit_id?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_ancestral_food?: boolean
          is_medicinal_plant?: boolean
          is_non_food?: boolean
          iva_rate?: number
          name: string
          owner_group_id?: string | null
          proposed_by_store_id?: string | null
          review_status?: string
          search_phonetic?: string | null
          search_text?: string | null
          siigo_id: string
          siigo_synced_at?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          dane_unit_code?: string | null
          dane_unit_name?: string | null
          default_unit_id?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_ancestral_food?: boolean
          is_medicinal_plant?: boolean
          is_non_food?: boolean
          iva_rate?: number
          name?: string
          owner_group_id?: string | null
          proposed_by_store_id?: string | null
          review_status?: string
          search_phonetic?: string | null
          search_text?: string | null
          siigo_id?: string
          siigo_synced_at?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_products_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_products_default_unit_id_fkey"
            columns: ["default_unit_id"]
            isOneToOne: false
            referencedRelation: "measurement_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_products_owner_group_id_fkey"
            columns: ["owner_group_id"]
            isOneToOne: false
            referencedRelation: "store_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_products_proposed_by_store_id_fkey"
            columns: ["proposed_by_store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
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
      clients: {
        Row: {
          created_at: string
          document_number: string
          email: string | null
          full_name: string
          id: string
          identification_type_id: string | null
          phone: string | null
          profile_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_number: string
          email?: string | null
          full_name: string
          id?: string
          identification_type_id?: string | null
          phone?: string | null
          profile_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_number?: string
          email?: string | null
          full_name?: string
          id?: string
          identification_type_id?: string | null
          phone?: string | null
          profile_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_identification_type_id_fkey"
            columns: ["identification_type_id"]
            isOneToOne: false
            referencedRelation: "identification_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      closed_account_emails: {
        Row: {
          closed_at: string
          email_hash: string
        }
        Insert: {
          closed_at?: string
          email_hash: string
        }
        Update: {
          closed_at?: string
          email_hash?: string
        }
        Relationships: []
      }
      delivery_addresses: {
        Row: {
          address_line: string
          buyer_id: string
          created_at: string
          delivery_instructions: string | null
          department: string
          id: string
          is_default: boolean
          label: string | null
          latitude: number | null
          longitude: number | null
          municipality: string
          neighborhood: string | null
        }
        Insert: {
          address_line: string
          buyer_id: string
          created_at?: string
          delivery_instructions?: string | null
          department?: string
          id?: string
          is_default?: boolean
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          municipality?: string
          neighborhood?: string | null
        }
        Update: {
          address_line?: string
          buyer_id?: string
          created_at?: string
          delivery_instructions?: string | null
          department?: string
          id?: string
          is_default?: boolean
          label?: string | null
          latitude?: number | null
          longitude?: number | null
          municipality?: string
          neighborhood?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "delivery_addresses_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      document_types: {
        Row: {
          created_at: string
          id: string
          is_required: boolean
          name: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_required?: boolean
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          is_required?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      email_change_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          current_email: string
          expires_at: string
          id: string
          max_attempts: number
          new_email: string
          request_ip: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          current_email: string
          expires_at: string
          id?: string
          max_attempts?: number
          new_email: string
          request_ip?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          current_email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          new_email?: string
          request_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
      identification_types: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          siigo_id_type: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          siigo_id_type?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          siigo_id_type?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          email: string
          expires_at: string
          id: string
          invitation_type: Database["public"]["Enums"]["invitation_type_enum"]
          invited_by: string | null
          marketplace_id: string | null
          role: string
          store_id: string | null
          token: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          email: string
          expires_at: string
          id?: string
          invitation_type: Database["public"]["Enums"]["invitation_type_enum"]
          invited_by?: string | null
          marketplace_id?: string | null
          role: string
          store_id?: string | null
          token: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          email?: string
          expires_at?: string
          id?: string
          invitation_type?: Database["public"]["Enums"]["invitation_type_enum"]
          invited_by?: string | null
          marketplace_id?: string | null
          role?: string
          store_id?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces_detail"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          accepted_ip: string | null
          document_id: string
          id: string
          user_id: string
        }
        Insert: {
          accepted_at?: string
          accepted_ip?: string | null
          document_id: string
          id?: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          accepted_ip?: string | null
          document_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "legal_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legal_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_documents: {
        Row: {
          file_name: string
          file_path: string
          id: string
          kind: string
          notes: string | null
          notified_at: string | null
          notified_count: number | null
          notify_failed: number | null
          published_at: string
          published_by: string | null
          version: number
        }
        Insert: {
          file_name: string
          file_path: string
          id?: string
          kind: string
          notes?: string | null
          notified_at?: string | null
          notified_count?: number | null
          notify_failed?: number | null
          published_at?: string
          published_by?: string | null
          version: number
        }
        Update: {
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          notes?: string | null
          notified_at?: string | null
          notified_count?: number | null
          notify_failed?: number | null
          published_at?: string
          published_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "legal_documents_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_staff: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          marketplace_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          marketplace_id: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          marketplace_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_staff_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_staff_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces_detail"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_staff_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplaces: {
        Row: {
          address: string | null
          business_hours: Json | null
          city: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          department: string
          description: string | null
          hover_gif_url: string | null
          id: string
          is_active: boolean
          latitude: number | null
          logistics_enabled: boolean
          logo_url: string | null
          longitude: number | null
          name: string
          runner_commission_type: string | null
          runner_commission_value: number | null
          runner_enabled: boolean
          siigo_cost_center_id: number | null
          slug: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          business_hours?: Json | null
          city?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          department?: string
          description?: string | null
          hover_gif_url?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          logistics_enabled?: boolean
          logo_url?: string | null
          longitude?: number | null
          name: string
          runner_commission_type?: string | null
          runner_commission_value?: number | null
          runner_enabled?: boolean
          siigo_cost_center_id?: number | null
          slug: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          business_hours?: Json | null
          city?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          department?: string
          description?: string | null
          hover_gif_url?: string | null
          id?: string
          is_active?: boolean
          latitude?: number | null
          logistics_enabled?: boolean
          logo_url?: string | null
          longitude?: number | null
          name?: string
          runner_commission_type?: string | null
          runner_commission_value?: number | null
          runner_enabled?: boolean
          siigo_cost_center_id?: number | null
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      measurement_units: {
        Row: {
          abbreviation: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          abbreviation: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          abbreviation?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      modules: {
        Row: {
          created_at: string
          description: string | null
          icon: string | null
          id: string
          is_active: boolean
          key: string
          label: string
          parent_id: string | null
          path: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          key: string
          label: string
          parent_id?: string | null
          path?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean
          key?: string
          label?: string
          parent_id?: string | null
          path?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "modules_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_recipients: {
        Row: {
          created_at: string
          id: string
          notification_id: string
          read_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          notification_id: string
          read_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notification_id?: string
          read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_recipients_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_recipients_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          created_by: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          message: string
          title: string
          type: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message: string
          title: string
          type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          message?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_address_changes: {
        Row: {
          applied_at: string | null
          buyer_id: string
          created_at: string
          created_by: string | null
          difference: number
          from_address_id: string | null
          id: string
          new_fee: number
          old_fee: number
          order_id: string
          paid_at: string | null
          refund_id: string | null
          status: string
          status_note: string | null
          to_address_id: string
          to_address_snapshot: Json
        }
        Insert: {
          applied_at?: string | null
          buyer_id: string
          created_at?: string
          created_by?: string | null
          difference: number
          from_address_id?: string | null
          id?: string
          new_fee: number
          old_fee: number
          order_id: string
          paid_at?: string | null
          refund_id?: string | null
          status: string
          status_note?: string | null
          to_address_id: string
          to_address_snapshot: Json
        }
        Update: {
          applied_at?: string | null
          buyer_id?: string
          created_at?: string
          created_by?: string | null
          difference?: number
          from_address_id?: string | null
          id?: string
          new_fee?: number
          old_fee?: number
          order_id?: string
          paid_at?: string | null
          refund_id?: string | null
          status?: string
          status_note?: string | null
          to_address_id?: string
          to_address_snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "order_address_changes_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_from_address_id_fkey"
            columns: ["from_address_id"]
            isOneToOne: false
            referencedRelation: "delivery_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_from_address_id_fkey"
            columns: ["from_address_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["delivery_address_id"]
          },
          {
            foreignKeyName: "order_address_changes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_address_changes_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "order_refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_to_address_id_fkey"
            columns: ["to_address_id"]
            isOneToOne: false
            referencedRelation: "delivery_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_address_changes_to_address_id_fkey"
            columns: ["to_address_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["delivery_address_id"]
          },
        ]
      }
      order_items: {
        Row: {
          cancelled_quantity: number
          catalog_name: string
          created_at: string
          id: string
          iva_rate: number
          list_unit_price: number | null
          notes: string | null
          order_id: string
          quantity: number
          store_product_id: string
          total_price: number
          unit_name: string
          unit_price: number
        }
        Insert: {
          cancelled_quantity?: number
          catalog_name: string
          created_at?: string
          id?: string
          iva_rate?: number
          list_unit_price?: number | null
          notes?: string | null
          order_id: string
          quantity: number
          store_product_id: string
          total_price: number
          unit_name: string
          unit_price: number
        }
        Update: {
          cancelled_quantity?: number
          catalog_name?: string
          created_at?: string
          id?: string
          iva_rate?: number
          list_unit_price?: number | null
          notes?: string | null
          order_id?: string
          quantity?: number
          store_product_id?: string
          total_price?: number
          unit_name?: string
          unit_price?: number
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
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      order_min_price_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          min_price: number
          notes: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          min_price: number
          notes?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          min_price?: number
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_min_price_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_refund_items: {
        Row: {
          amount: number
          id: string
          order_item_id: string
          quantity: number
          refund_id: string
        }
        Insert: {
          amount: number
          id?: string
          order_item_id: string
          quantity: number
          refund_id: string
        }
        Update: {
          amount?: number
          id?: string
          order_item_id?: string
          quantity?: number
          refund_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_refund_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refund_items_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "order_refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      order_refunds: {
        Row: {
          buyer_id: string
          created_at: string
          created_by: string | null
          delivery_amount: number
          id: string
          liable: string
          messages_amount: number
          method: string
          money_paid_at: string | null
          money_paid_by: string | null
          money_reference: string | null
          order_id: string
          origin: string
          platform_commission_amount: number
          pqrs_id: string | null
          products_amount: number
          scope: string
          service_commission_amount: number
          status: string
          store_id: string
          store_order_id: string | null
          total_amount: number
        }
        Insert: {
          buyer_id: string
          created_at?: string
          created_by?: string | null
          delivery_amount?: number
          id?: string
          liable: string
          messages_amount?: number
          method?: string
          money_paid_at?: string | null
          money_paid_by?: string | null
          money_reference?: string | null
          order_id: string
          origin?: string
          platform_commission_amount?: number
          pqrs_id?: string | null
          products_amount: number
          scope: string
          service_commission_amount?: number
          status?: string
          store_id: string
          store_order_id?: string | null
          total_amount: number
        }
        Update: {
          buyer_id?: string
          created_at?: string
          created_by?: string | null
          delivery_amount?: number
          id?: string
          liable?: string
          messages_amount?: number
          method?: string
          money_paid_at?: string | null
          money_paid_by?: string | null
          money_reference?: string | null
          order_id?: string
          origin?: string
          platform_commission_amount?: number
          pqrs_id?: string | null
          products_amount?: number
          scope?: string
          service_commission_amount?: number
          status?: string
          store_id?: string
          store_order_id?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_refunds_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_money_paid_by_fkey"
            columns: ["money_paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "order_refunds_pqrs_id_fkey"
            columns: ["pqrs_id"]
            isOneToOne: true
            referencedRelation: "pqrs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_refunds_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "order_refunds_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_store_limit_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          max_stores: number
          notes: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          max_stores: number
          notes?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          max_stores?: number
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_store_limit_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_change_fee: number
          bay_ready_at: string | null
          bay_ready_by: string | null
          buyer_id: string | null
          buyer_type: Database["public"]["Enums"]["buyer_type"]
          cancel_actor: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          client_id: string | null
          client_idempotency_key: string | null
          code: string
          consecutive: number
          created_at: string
          credit_applied: number
          credit_released_at: string | null
          delivery_address_id: string | null
          delivery_address_snapshot: Json | null
          delivery_fee: number
          delivery_mode: string
          discount: number
          expired_at: string | null
          fulfillment: string
          id: string
          logistics_dispatched_at: string | null
          logistics_dispatched_by: string | null
          logistics_required: boolean
          messages_amount: number
          notes: string | null
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          platform_commission_amount: number
          pricing_settings_id: string | null
          runner_commission_amount: number | null
          runner_commission_type: string | null
          runner_commission_value: number | null
          runner_required: boolean
          service_commission_amount: number
          status: Database["public"]["Enums"]["order_status"]
          store_delivery_collection: string | null
          store_delivery_fee: number | null
          subtotal: number
          total: number
          updated_at: string
        }
        Insert: {
          address_change_fee?: number
          bay_ready_at?: string | null
          bay_ready_by?: string | null
          buyer_id?: string | null
          buyer_type?: Database["public"]["Enums"]["buyer_type"]
          cancel_actor?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id?: string | null
          client_idempotency_key?: string | null
          code?: string
          consecutive?: number
          created_at?: string
          credit_applied?: number
          credit_released_at?: string | null
          delivery_address_id?: string | null
          delivery_address_snapshot?: Json | null
          delivery_fee?: number
          delivery_mode?: string
          discount?: number
          expired_at?: string | null
          fulfillment?: string
          id?: string
          logistics_dispatched_at?: string | null
          logistics_dispatched_by?: string | null
          logistics_required?: boolean
          messages_amount?: number
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          platform_commission_amount?: number
          pricing_settings_id?: string | null
          runner_commission_amount?: number | null
          runner_commission_type?: string | null
          runner_commission_value?: number | null
          runner_required?: boolean
          service_commission_amount?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_delivery_collection?: string | null
          store_delivery_fee?: number | null
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Update: {
          address_change_fee?: number
          bay_ready_at?: string | null
          bay_ready_by?: string | null
          buyer_id?: string | null
          buyer_type?: Database["public"]["Enums"]["buyer_type"]
          cancel_actor?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id?: string | null
          client_idempotency_key?: string | null
          code?: string
          consecutive?: number
          created_at?: string
          credit_applied?: number
          credit_released_at?: string | null
          delivery_address_id?: string | null
          delivery_address_snapshot?: Json | null
          delivery_fee?: number
          delivery_mode?: string
          discount?: number
          expired_at?: string | null
          fulfillment?: string
          id?: string
          logistics_dispatched_at?: string | null
          logistics_dispatched_by?: string | null
          logistics_required?: boolean
          messages_amount?: number
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          platform_commission_amount?: number
          pricing_settings_id?: string | null
          runner_commission_amount?: number | null
          runner_commission_type?: string | null
          runner_commission_value?: number | null
          runner_required?: boolean
          service_commission_amount?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_delivery_collection?: string | null
          store_delivery_fee?: number | null
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_address_id_fkey"
            columns: ["delivery_address_id"]
            isOneToOne: false
            referencedRelation: "delivery_addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_address_id_fkey"
            columns: ["delivery_address_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["delivery_address_id"]
          },
          {
            foreignKeyName: "orders_pricing_settings_id_fkey"
            columns: ["pricing_settings_id"]
            isOneToOne: false
            referencedRelation: "pricing_settings_history"
            referencedColumns: ["id"]
          },
        ]
      }
      password_change_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          max_attempts: number
          request_ip: string | null
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          user_id?: string
        }
        Relationships: []
      }
      password_reset_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          max_attempts: number
          request_ip: string | null
          reset_token: string | null
          reset_token_expires_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          address_change_id: string | null
          amount: number
          callback_response: Json | null
          created_at: string
          id: string
          order_id: string
          payment_method: string | null
          payment_method_label: string | null
          payment_url: string | null
          provider: string
          provider_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          str_id_pago: string
          updated_at: string
        }
        Insert: {
          address_change_id?: string | null
          amount: number
          callback_response?: Json | null
          created_at?: string
          id?: string
          order_id: string
          payment_method?: string | null
          payment_method_label?: string | null
          payment_url?: string | null
          provider?: string
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          str_id_pago: string
          updated_at?: string
        }
        Update: {
          address_change_id?: string | null
          amount?: number
          callback_response?: Json | null
          created_at?: string
          id?: string
          order_id?: string
          payment_method?: string | null
          payment_method_label?: string | null
          payment_url?: string | null
          provider?: string
          provider_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          str_id_pago?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_payments_order"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_payments_order"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "payments_address_change_id_fkey"
            columns: ["address_change_id"]
            isOneToOne: false
            referencedRelation: "order_address_changes"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_items: {
        Row: {
          amount: number
          bank_account_id: string
          created_at: string
          failed_at: string | null
          failed_by: string | null
          id: string
          is_test: boolean
          paid_at: string | null
          paid_batch: string | null
          paid_by: string | null
          payout_id: string
          store_charge_id: string | null
          store_id: string
          store_order_id: string | null
        }
        Insert: {
          amount: number
          bank_account_id: string
          created_at?: string
          failed_at?: string | null
          failed_by?: string | null
          id?: string
          is_test?: boolean
          paid_at?: string | null
          paid_batch?: string | null
          paid_by?: string | null
          payout_id: string
          store_charge_id?: string | null
          store_id: string
          store_order_id?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string
          created_at?: string
          failed_at?: string | null
          failed_by?: string | null
          id?: string
          is_test?: boolean
          paid_at?: string | null
          paid_batch?: string | null
          paid_by?: string | null
          payout_id?: string
          store_charge_id?: string | null
          store_id?: string
          store_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payout_items_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "store_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_items_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_items_store_charge_id_fkey"
            columns: ["store_charge_id"]
            isOneToOne: false
            referencedRelation: "store_charges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_items_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_items_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "payout_items_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_settings_history: {
        Row: {
          changed_by: string | null
          created_at: string
          hold_days: number
          id: string
          notes: string | null
          payment_concept: string
          test_amount: number
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          hold_days?: number
          id?: string
          notes?: string | null
          payment_concept?: string
          test_amount?: number
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          hold_days?: number
          id?: string
          notes?: string | null
          payment_concept?: string
          test_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payout_settings_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          consecutive: number
          created_at: string
          file_name: string | null
          file_path: string | null
          file_regenerated_at: string | null
          file_regenerated_by: string | null
          generated_at: string | null
          generated_by: string | null
          id: string
          items_count: number
          kind: string
          notes: string | null
          scheduled_for: string
          settings_id: string | null
          status: string
          total_amount: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          consecutive?: never
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_regenerated_at?: string | null
          file_regenerated_by?: string | null
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          items_count?: number
          kind?: string
          notes?: string | null
          scheduled_for: string
          settings_id?: string | null
          status?: string
          total_amount?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          consecutive?: never
          created_at?: string
          file_name?: string | null
          file_path?: string | null
          file_regenerated_at?: string | null
          file_regenerated_by?: string | null
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          items_count?: number
          kind?: string
          notes?: string | null
          scheduled_for?: string
          settings_id?: string | null
          status?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "payouts_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_file_regenerated_by_fkey"
            columns: ["file_regenerated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_settings_id_fkey"
            columns: ["settings_id"]
            isOneToOne: false
            referencedRelation: "payout_settings_history"
            referencedColumns: ["id"]
          },
        ]
      }
      person_type_identification_types: {
        Row: {
          identification_type_id: string
          person_type_id: string
        }
        Insert: {
          identification_type_id: string
          person_type_id: string
        }
        Update: {
          identification_type_id?: string
          person_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_type_identification_types_identification_type_id_fkey"
            columns: ["identification_type_id"]
            isOneToOne: false
            referencedRelation: "identification_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_type_identification_types_person_type_id_fkey"
            columns: ["person_type_id"]
            isOneToOne: false
            referencedRelation: "person_types"
            referencedColumns: ["id"]
          },
        ]
      }
      person_types: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          requires_business_name: boolean
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          requires_business_name?: boolean
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          requires_business_name?: boolean
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      pibox_booking_events: {
        Row: {
          booking_id: string | null
          driver_name: string | null
          driver_phone: string | null
          event_booking_id: string | null
          event_cd: number
          event_created_at: string | null
          id: number
          order_id: string | null
          package_id: string | null
          payload: Json
          received_at: string
          relaunched_to_id: string | null
          status_cd: number | null
          store_order_id: string | null
          vehicle_plates: string | null
        }
        Insert: {
          booking_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          event_booking_id?: string | null
          event_cd: number
          event_created_at?: string | null
          id?: never
          order_id?: string | null
          package_id?: string | null
          payload: Json
          received_at?: string
          relaunched_to_id?: string | null
          status_cd?: number | null
          store_order_id?: string | null
          vehicle_plates?: string | null
        }
        Update: {
          booking_id?: string | null
          driver_name?: string | null
          driver_phone?: string | null
          event_booking_id?: string | null
          event_cd?: number
          event_created_at?: string | null
          id?: never
          order_id?: string | null
          package_id?: string | null
          payload?: Json
          received_at?: string
          relaunched_to_id?: string | null
          status_cd?: number | null
          store_order_id?: string | null
          vehicle_plates?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pibox_booking_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pibox_booking_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "pibox_booking_events_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "pibox_booking_events_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pibox_bookings: {
        Row: {
          alias_booking_ids: string[]
          booking_id: string
          canceled_pickup_reason_cd: number | null
          created_at: string
          currency: string
          driver_name: string | null
          driver_phone: string | null
          estimated_cost: number | null
          estimated_trip_minutes: number | null
          final_cost: number | null
          id: string
          is_active: boolean
          last_event_at: string | null
          not_received_reason_cd: number | null
          order_id: string | null
          package_id: string | null
          package_status_cd: number | null
          picked_up_at: string | null
          pickup_validation_code: string | null
          raw: Json | null
          relaunched_to_booking_id: string | null
          status_cd: number | null
          store_order_id: string | null
          tracking_link: string | null
          updated_at: string
          validation_code: string | null
          vehicle_plates: string | null
        }
        Insert: {
          alias_booking_ids?: string[]
          booking_id: string
          canceled_pickup_reason_cd?: number | null
          created_at?: string
          currency?: string
          driver_name?: string | null
          driver_phone?: string | null
          estimated_cost?: number | null
          estimated_trip_minutes?: number | null
          final_cost?: number | null
          id?: string
          is_active?: boolean
          last_event_at?: string | null
          not_received_reason_cd?: number | null
          order_id?: string | null
          package_id?: string | null
          package_status_cd?: number | null
          picked_up_at?: string | null
          pickup_validation_code?: string | null
          raw?: Json | null
          relaunched_to_booking_id?: string | null
          status_cd?: number | null
          store_order_id?: string | null
          tracking_link?: string | null
          updated_at?: string
          validation_code?: string | null
          vehicle_plates?: string | null
        }
        Update: {
          alias_booking_ids?: string[]
          booking_id?: string
          canceled_pickup_reason_cd?: number | null
          created_at?: string
          currency?: string
          driver_name?: string | null
          driver_phone?: string | null
          estimated_cost?: number | null
          estimated_trip_minutes?: number | null
          final_cost?: number | null
          id?: string
          is_active?: boolean
          last_event_at?: string | null
          not_received_reason_cd?: number | null
          order_id?: string | null
          package_id?: string | null
          package_status_cd?: number | null
          picked_up_at?: string | null
          pickup_validation_code?: string | null
          raw?: Json | null
          relaunched_to_booking_id?: string | null
          status_cd?: number | null
          store_order_id?: string | null
          tracking_link?: string | null
          updated_at?: string
          validation_code?: string | null
          vehicle_plates?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pibox_bookings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pibox_bookings_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "pibox_bookings_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "pibox_bookings_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_pause_history: {
        Row: {
          changed_by: string | null
          created_at: string
          expected_back_at: string | null
          id: string
          internal_note: string | null
          paused: boolean
          public_message: string | null
          reason: string | null
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          expected_back_at?: string | null
          id?: string
          internal_note?: string | null
          paused: boolean
          public_message?: string | null
          reason?: string | null
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          expected_back_at?: string | null
          id?: string
          internal_note?: string | null
          paused?: boolean
          public_message?: string | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_pause_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pqrs: {
        Row: {
          buyer_id: string | null
          client_idempotency_key: string | null
          code: string | null
          consecutive: number
          created_at: string
          description: string
          id: string
          kind: string
          liable: string | null
          opened_as: string
          opened_by: string
          order_id: string | null
          outcome: string | null
          reason: string
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          settings_id: string | null
          status: string
          store_id: string | null
          store_order_id: string | null
          store_responded_at: string | null
          store_responded_by: string | null
          store_response: string | null
          store_response_due_at: string | null
          subject: string
          updated_at: string
        }
        Insert: {
          buyer_id?: string | null
          client_idempotency_key?: string | null
          code?: string | null
          consecutive?: number
          created_at?: string
          description: string
          id?: string
          kind: string
          liable?: string | null
          opened_as: string
          opened_by: string
          order_id?: string | null
          outcome?: string | null
          reason: string
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settings_id?: string | null
          status: string
          store_id?: string | null
          store_order_id?: string | null
          store_responded_at?: string | null
          store_responded_by?: string | null
          store_response?: string | null
          store_response_due_at?: string | null
          subject: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string | null
          client_idempotency_key?: string | null
          code?: string | null
          consecutive?: number
          created_at?: string
          description?: string
          id?: string
          kind?: string
          liable?: string | null
          opened_as?: string
          opened_by?: string
          order_id?: string | null
          outcome?: string | null
          reason?: string
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settings_id?: string | null
          status?: string
          store_id?: string | null
          store_order_id?: string | null
          store_responded_at?: string | null
          store_responded_by?: string | null
          store_response?: string | null
          store_response_due_at?: string | null
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pqrs_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "pqrs_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_settings_id_fkey"
            columns: ["settings_id"]
            isOneToOne: false
            referencedRelation: "pqrs_settings_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "pqrs_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_store_responded_by_fkey"
            columns: ["store_responded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pqrs_attachments: {
        Row: {
          created_at: string
          id: string
          message_id: string | null
          mime_type: string | null
          path: string
          pqrs_id: string
          size_bytes: number | null
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          path: string
          pqrs_id: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string | null
          mime_type?: string | null
          path?: string
          pqrs_id?: string
          size_bytes?: number | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pqrs_attachments_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "pqrs_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_attachments_pqrs_id_fkey"
            columns: ["pqrs_id"]
            isOneToOne: false
            referencedRelation: "pqrs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pqrs_items: {
        Row: {
          catalog_name: string
          created_at: string
          id: string
          order_item_id: string
          pqrs_id: string
          quantity: number
          unit_name: string | null
          unit_price: number
        }
        Insert: {
          catalog_name: string
          created_at?: string
          id?: string
          order_item_id: string
          pqrs_id: string
          quantity: number
          unit_name?: string | null
          unit_price: number
        }
        Update: {
          catalog_name?: string
          created_at?: string
          id?: string
          order_item_id?: string
          pqrs_id?: string
          quantity?: number
          unit_name?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "pqrs_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_items_pqrs_id_fkey"
            columns: ["pqrs_id"]
            isOneToOne: false
            referencedRelation: "pqrs"
            referencedColumns: ["id"]
          },
        ]
      }
      pqrs_messages: {
        Row: {
          author_as: string
          author_id: string | null
          body: string
          client_idempotency_key: string | null
          created_at: string
          id: string
          is_internal: boolean
          pqrs_id: string
        }
        Insert: {
          author_as: string
          author_id?: string | null
          body: string
          client_idempotency_key?: string | null
          created_at?: string
          id?: string
          is_internal?: boolean
          pqrs_id: string
        }
        Update: {
          author_as?: string
          author_id?: string | null
          body?: string
          client_idempotency_key?: string | null
          created_at?: string
          id?: string
          is_internal?: boolean
          pqrs_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pqrs_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pqrs_messages_pqrs_id_fkey"
            columns: ["pqrs_id"]
            isOneToOne: false
            referencedRelation: "pqrs"
            referencedColumns: ["id"]
          },
        ]
      }
      pqrs_settings_history: {
        Row: {
          changed_by: string | null
          claim_window_hours: number
          created_at: string
          id: string
          notes: string | null
          store_response_hours: number
        }
        Insert: {
          changed_by?: string | null
          claim_window_hours?: number
          created_at?: string
          id?: string
          notes?: string | null
          store_response_hours?: number
        }
        Update: {
          changed_by?: string | null
          claim_window_hours?: number
          created_at?: string
          id?: string
          notes?: string | null
          store_response_hours?: number
        }
        Relationships: [
          {
            foreignKeyName: "pqrs_settings_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_settings_history: {
        Row: {
          change_type: string
          changed_by: string | null
          created_at: string
          id: string
          message_unit_price: number
          messages_per_order: number
          notes: string | null
          order_min_price: number | null
          order_min_weight_kg: number | null
          platform_commission_rate: number
          service_commission_rate: number
          siigo_delivery_product_code: string
          siigo_platform_product_code: string | null
          siigo_third_party_product_code: string | null
        }
        Insert: {
          change_type?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          message_unit_price: number
          messages_per_order: number
          notes?: string | null
          order_min_price?: number | null
          order_min_weight_kg?: number | null
          platform_commission_rate: number
          service_commission_rate: number
          siigo_delivery_product_code: string
          siigo_platform_product_code?: string | null
          siigo_third_party_product_code?: string | null
        }
        Update: {
          change_type?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          message_unit_price?: number
          messages_per_order?: number
          notes?: string | null
          order_min_price?: number | null
          order_min_weight_kg?: number | null
          platform_commission_rate?: number
          service_commission_rate?: number
          siigo_delivery_product_code?: string
          siigo_platform_product_code?: string | null
          siigo_third_party_product_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pricing_settings_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      product_stock_movements: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          quantity: number
          reference_id: string | null
          reference_type: string | null
          registered_by: string | null
          store_id: string
          store_product_id: string
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          registered_by?: string | null
          store_id: string
          store_product_id: string
          type: Database["public"]["Enums"]["stock_movement_type"]
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          registered_by?: string | null
          store_id?: string
          store_product_id?: string
          type?: Database["public"]["Enums"]["stock_movement_type"]
        }
        Relationships: [
          {
            foreignKeyName: "product_stock_movements_registered_by_fkey"
            columns: ["registered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_movements_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          anonymized_at: string | null
          avatar_url: string | null
          business_name: string | null
          buyer_type: string | null
          contact_name: string | null
          created_at: string
          document_number: string | null
          document_type: string | null
          email: string
          full_name: string
          id: string
          identification_type_id: string | null
          is_active: boolean
          language: Database["public"]["Enums"]["app_language"]
          onboarding_seen: string[]
          person_type: string | null
          person_type_id: string | null
          phone: string | null
          phone_verified_at: string | null
          reputation_score: number | null
          role_id: string
          siigo_customer_id: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
          whatsapp_notifications: boolean
        }
        Insert: {
          anonymized_at?: string | null
          avatar_url?: string | null
          business_name?: string | null
          buyer_type?: string | null
          contact_name?: string | null
          created_at?: string
          document_number?: string | null
          document_type?: string | null
          email: string
          full_name: string
          id: string
          identification_type_id?: string | null
          is_active?: boolean
          language?: Database["public"]["Enums"]["app_language"]
          onboarding_seen?: string[]
          person_type?: string | null
          person_type_id?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          reputation_score?: number | null
          role_id: string
          siigo_customer_id?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          whatsapp_notifications?: boolean
        }
        Update: {
          anonymized_at?: string | null
          avatar_url?: string | null
          business_name?: string | null
          buyer_type?: string | null
          contact_name?: string | null
          created_at?: string
          document_number?: string | null
          document_type?: string | null
          email?: string
          full_name?: string
          id?: string
          identification_type_id?: string | null
          is_active?: boolean
          language?: Database["public"]["Enums"]["app_language"]
          onboarding_seen?: string[]
          person_type?: string | null
          person_type_id?: string | null
          phone?: string | null
          phone_verified_at?: string | null
          reputation_score?: number | null
          role_id?: string
          siigo_customer_id?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          whatsapp_notifications?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profiles_identification_type_id_fkey"
            columns: ["identification_type_id"]
            isOneToOne: false
            referencedRelation: "identification_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_person_type_id_fkey"
            columns: ["person_type_id"]
            isOneToOne: false
            referencedRelation: "person_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          action_id: string
          created_at: string
          id: string
          module_id: string
          role_id: string
          updated_at: string
        }
        Insert: {
          action_id: string
          created_at?: string
          id?: string
          module_id: string
          role_id: string
          updated_at?: string
        }
        Update: {
          action_id?: string
          created_at?: string
          id?: string
          module_id?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "actions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          is_system: boolean
          label: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          label: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          label?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      shopping_list_items: {
        Row: {
          created_at: string
          id: string
          list_id: string
          quantity: number
          store_product_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          list_id: string
          quantity: number
          store_product_id: string
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string
          quantity?: number
          store_product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_items_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_lists: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          share_token: string | null
          source_order_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          share_token?: string | null
          source_order_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          share_token?: string | null
          source_order_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_lists_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_lists_source_order_id_fkey"
            columns: ["source_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_lists_source_order_id_fkey"
            columns: ["source_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
        ]
      }
      signup_email_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          max_attempts: number
          request_ip: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          request_ip?: string | null
        }
        Relationships: []
      }
      siigo_address_change_invoices: {
        Row: {
          address_change_id: string
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          order_id: string
          request_payload: Json | null
          response_payload: Json | null
          siigo_invoice_id: string | null
          siigo_number: string | null
          stamped: boolean
          status: string
          updated_at: string
        }
        Insert: {
          address_change_id: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          order_id: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_invoice_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          address_change_id?: string
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          order_id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_invoice_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "siigo_address_change_invoices_address_change_id_fkey"
            columns: ["address_change_id"]
            isOneToOne: true
            referencedRelation: "order_address_changes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "siigo_address_change_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "siigo_address_change_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
        ]
      }
      siigo_balance_reports: {
        Row: {
          account_end: string | null
          account_start: string | null
          branch_office: number | null
          created_at: string
          created_by: string | null
          file_id: string
          file_url: string
          id: string
          identification: string | null
          includes_tax_difference: boolean
          kind: string
          month_end: number
          month_start: number
          third_party_name: string | null
          year: number
        }
        Insert: {
          account_end?: string | null
          account_start?: string | null
          branch_office?: number | null
          created_at?: string
          created_by?: string | null
          file_id: string
          file_url: string
          id?: string
          identification?: string | null
          includes_tax_difference: boolean
          kind: string
          month_end: number
          month_start: number
          third_party_name?: string | null
          year: number
        }
        Update: {
          account_end?: string | null
          account_start?: string | null
          branch_office?: number | null
          created_at?: string
          created_by?: string | null
          file_id?: string
          file_url?: string
          id?: string
          identification?: string | null
          includes_tax_difference?: boolean
          kind?: string
          month_end?: number
          month_start?: number
          third_party_name?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "siigo_balance_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      siigo_credit_notes: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          refund_id: string
          request_payload: Json | null
          response_payload: Json | null
          siigo_credit_note_id: string | null
          siigo_number: string | null
          stamped: boolean
          status: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          refund_id: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_credit_note_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          refund_id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_credit_note_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "siigo_credit_notes_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: true
            referencedRelation: "order_refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      siigo_invoices: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_error: string | null
          order_id: string
          request_payload: Json | null
          response_payload: Json | null
          siigo_invoice_id: string | null
          siigo_number: string | null
          stamped: boolean
          status: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          order_id: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_invoice_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_error?: string | null
          order_id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          siigo_invoice_id?: string | null
          siigo_number?: string | null
          stamped?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "siigo_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "siigo_invoices_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
        ]
      }
      store_bank_accounts: {
        Row: {
          account_kind: string | null
          account_number: string | null
          authorization_accepted_at: string | null
          authorization_version: string | null
          bank_beneficiary_status: string | null
          bank_code: string | null
          bbva_office_code: string | null
          breb_key: string | null
          breb_key_type: string | null
          corrected_from: string | null
          correction_note: string | null
          created_at: string
          created_by: string | null
          holder_address: string
          holder_document_dv: string
          holder_document_number: string
          holder_document_type: string
          holder_email: string | null
          holder_name: string
          id: string
          is_current: boolean
          payment_method: string
          rejection_reason: string | null
          status: string
          store_id: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          account_kind?: string | null
          account_number?: string | null
          authorization_accepted_at?: string | null
          authorization_version?: string | null
          bank_beneficiary_status?: string | null
          bank_code?: string | null
          bbva_office_code?: string | null
          breb_key?: string | null
          breb_key_type?: string | null
          corrected_from?: string | null
          correction_note?: string | null
          created_at?: string
          created_by?: string | null
          holder_address: string
          holder_document_dv?: string
          holder_document_number: string
          holder_document_type: string
          holder_email?: string | null
          holder_name: string
          id?: string
          is_current?: boolean
          payment_method?: string
          rejection_reason?: string | null
          status?: string
          store_id: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          account_kind?: string | null
          account_number?: string | null
          authorization_accepted_at?: string | null
          authorization_version?: string | null
          bank_beneficiary_status?: string | null
          bank_code?: string | null
          bbva_office_code?: string | null
          breb_key?: string | null
          breb_key_type?: string | null
          corrected_from?: string | null
          correction_note?: string | null
          created_at?: string
          created_by?: string | null
          holder_address?: string
          holder_document_dv?: string
          holder_document_number?: string
          holder_document_type?: string
          holder_email?: string | null
          holder_name?: string
          id?: string
          is_current?: boolean
          payment_method?: string
          rejection_reason?: string | null
          status?: string
          store_id?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_bank_accounts_bank_code_fkey"
            columns: ["bank_code"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "store_bank_accounts_corrected_from_fkey"
            columns: ["corrected_from"]
            isOneToOne: false
            referencedRelation: "store_bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_bank_accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_bank_accounts_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_bank_accounts_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_buyer_blocks: {
        Row: {
          blocked_by: string | null
          buyer_id: string
          created_at: string
          id: string
          lift_notes: string | null
          lifted_at: string | null
          lifted_by: string | null
          pqrs_id: string | null
          reason: string
          store_id: string
        }
        Insert: {
          blocked_by?: string | null
          buyer_id: string
          created_at?: string
          id?: string
          lift_notes?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          pqrs_id?: string | null
          reason: string
          store_id: string
        }
        Update: {
          blocked_by?: string | null
          buyer_id?: string
          created_at?: string
          id?: string
          lift_notes?: string | null
          lifted_at?: string | null
          lifted_by?: string | null
          pqrs_id?: string | null
          reason?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_buyer_blocks_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_buyer_blocks_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_buyer_blocks_lifted_by_fkey"
            columns: ["lifted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_buyer_blocks_pqrs_id_fkey"
            columns: ["pqrs_id"]
            isOneToOne: false
            referencedRelation: "pqrs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_buyer_blocks_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      store_category_links: {
        Row: {
          category_id: string
          created_at: string
          id: string
          store_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          store_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_category_links_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_category_links_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_charges: {
        Row: {
          amount: number
          created_at: string
          id: string
          refund_id: string
          store_id: string
          store_order_id: string | null
          void_notes: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          refund_id: string
          store_id: string
          store_order_id?: string | null
          void_notes?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          refund_id?: string
          store_id?: string
          store_order_id?: string | null
          void_notes?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_charges_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: true
            referencedRelation: "order_refunds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_charges_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_charges_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "store_charges_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_charges_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_document_events: {
        Row: {
          actor_id: string | null
          created_at: string
          document_type_id: string
          event_type: string
          file_url: string
          id: string
          previous_status: string | null
          status: string
          store_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          document_type_id: string
          event_type: string
          file_url: string
          id?: string
          previous_status?: string | null
          status: string
          store_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          document_type_id?: string
          event_type?: string
          file_url?: string
          id?: string
          previous_status?: string | null
          status?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_document_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_document_events_document_type_id_fkey"
            columns: ["document_type_id"]
            isOneToOne: false
            referencedRelation: "document_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_document_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_documents: {
        Row: {
          created_at: string
          document_type_id: string
          file_url: string
          id: string
          status: string
          store_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_type_id: string
          file_url: string
          id?: string
          status?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_type_id?: string
          file_url?: string
          id?: string
          status?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_documents_document_type_id_fkey"
            columns: ["document_type_id"]
            isOneToOne: false
            referencedRelation: "document_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_documents_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_favorites: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          store_id: string
        }
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          store_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_favorites_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_favorites_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_members: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          role_id: string
          store_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          role_id: string
          store_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          role_id?: string
          store_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_members_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_members_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_offers: {
        Row: {
          created_at: string
          discount_pct: number | null
          ends_at: string | null
          id: string
          is_featured: boolean
          label: string | null
          max_qty_per_order: number | null
          special_price: number | null
          starts_at: string
          status: string
          store_product_id: string
        }
        Insert: {
          created_at?: string
          discount_pct?: number | null
          ends_at?: string | null
          id?: string
          is_featured?: boolean
          label?: string | null
          max_qty_per_order?: number | null
          special_price?: number | null
          starts_at: string
          status?: string
          store_product_id: string
        }
        Update: {
          created_at?: string
          discount_pct?: number | null
          ends_at?: string | null
          id?: string
          is_featured?: boolean
          label?: string | null
          max_qty_per_order?: number | null
          special_price?: number | null
          starts_at?: string
          status?: string
          store_product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_offers_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_offers_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      store_order_bay_photos: {
        Row: {
          created_at: string
          id: string
          mime_type: string | null
          path: string
          source: string
          store_order_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          mime_type?: string | null
          path: string
          source?: string
          store_order_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          mime_type?: string | null
          path?: string
          source?: string
          store_order_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_order_bay_photos_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "store_order_bay_photos_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      store_order_status_history: {
        Row: {
          aviso_del_pedido: boolean
          changed_by: string | null
          created_at: string
          id: string
          is_reversal: boolean
          notes: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_order_id: string
        }
        Insert: {
          aviso_del_pedido?: boolean
          changed_by?: string | null
          created_at?: string
          id?: string
          is_reversal?: boolean
          notes?: string | null
          status: Database["public"]["Enums"]["order_status"]
          store_order_id: string
        }
        Update: {
          aviso_del_pedido?: boolean
          changed_by?: string | null
          created_at?: string
          id?: string
          is_reversal?: boolean
          notes?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          store_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_order_status_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_order_status_history_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "store_order_status_history_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      store_orders: {
        Row: {
          bay_damaged: boolean
          bay_evidence_updated_at: string | null
          bay_observation: string | null
          bay_received_at: string | null
          bay_received_by: string | null
          cancel_actor: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          code: string
          collected_at: string | null
          collected_by: string | null
          created_at: string
          has_refrigerated: boolean
          id: string
          notes: string | null
          order_id: string
          packing_notes: string | null
          split_index: number
          status: Database["public"]["Enums"]["order_status"]
          store_evidence_at: string | null
          store_evidence_by: string | null
          store_id: string
          store_observation: string | null
          subtotal: number
          updated_at: string
        }
        Insert: {
          bay_damaged?: boolean
          bay_evidence_updated_at?: string | null
          bay_observation?: string | null
          bay_received_at?: string | null
          bay_received_by?: string | null
          cancel_actor?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          code?: string
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          has_refrigerated?: boolean
          id?: string
          notes?: string | null
          order_id: string
          packing_notes?: string | null
          split_index?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_evidence_at?: string | null
          store_evidence_by?: string | null
          store_id: string
          store_observation?: string | null
          subtotal?: number
          updated_at?: string
        }
        Update: {
          bay_damaged?: boolean
          bay_evidence_updated_at?: string | null
          bay_observation?: string | null
          bay_received_at?: string | null
          bay_received_by?: string | null
          cancel_actor?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          code?: string
          collected_at?: string | null
          collected_by?: string | null
          created_at?: string
          has_refrigerated?: boolean
          id?: string
          notes?: string | null
          order_id?: string
          packing_notes?: string | null
          split_index?: number
          status?: Database["public"]["Enums"]["order_status"]
          store_evidence_at?: string | null
          store_evidence_by?: string | null
          store_id?: string
          store_observation?: string | null
          subtotal?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "store_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      store_product_price_changes: {
        Row: {
          changed_by: string | null
          created_at: string
          field: string
          id: string
          new_value: number | null
          old_value: number | null
          origin: string
          reverts_id: string | null
          store_id: string
          store_product_id: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          field: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          origin: string
          reverts_id?: string | null
          store_id: string
          store_product_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          field?: string
          id?: string
          new_value?: number | null
          old_value?: number | null
          origin?: string
          reverts_id?: string | null
          store_id?: string
          store_product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_product_price_changes_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_product_price_changes_reverts_id_fkey"
            columns: ["reverts_id"]
            isOneToOne: false
            referencedRelation: "store_product_price_changes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_product_price_changes_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_product_price_changes_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_product_price_changes_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["id"]
          },
        ]
      }
      store_products: {
        Row: {
          catalog_product_id: string
          code: string | null
          created_at: string
          featured_at: string | null
          id: string
          is_active: boolean
          is_featured: boolean
          last_price_update: string | null
          min_order_qty: number
          price_change_origin: string | null
          price_changed_by: string | null
          price_per_unit: number
          stock: number
          store_id: string
          unit_id: string
          updated_at: string
          updated_by_bot: boolean
          wholesale_min_qty: number | null
          wholesale_price: number | null
        }
        Insert: {
          catalog_product_id: string
          code?: string | null
          created_at?: string
          featured_at?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          last_price_update?: string | null
          min_order_qty?: number
          price_change_origin?: string | null
          price_changed_by?: string | null
          price_per_unit: number
          stock?: number
          store_id: string
          unit_id: string
          updated_at?: string
          updated_by_bot?: boolean
          wholesale_min_qty?: number | null
          wholesale_price?: number | null
        }
        Update: {
          catalog_product_id?: string
          code?: string | null
          created_at?: string
          featured_at?: string | null
          id?: string
          is_active?: boolean
          is_featured?: boolean
          last_price_update?: string | null
          min_order_qty?: number
          price_change_origin?: string | null
          price_changed_by?: string | null
          price_per_unit?: number
          stock?: number
          store_id?: string
          unit_id?: string
          updated_at?: string
          updated_by_bot?: boolean
          wholesale_min_qty?: number | null
          wholesale_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "store_products_catalog_product_id_fkey"
            columns: ["catalog_product_id"]
            isOneToOne: false
            referencedRelation: "catalog_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_products_catalog_product_id_fkey"
            columns: ["catalog_product_id"]
            isOneToOne: false
            referencedRelation: "vitrina_productos"
            referencedColumns: ["catalog_product_id"]
          },
          {
            foreignKeyName: "store_products_price_changed_by_fkey"
            columns: ["price_changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_products_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "measurement_units"
            referencedColumns: ["id"]
          },
        ]
      }
      store_reviews: {
        Row: {
          buyer_id: string
          comment: string | null
          created_at: string
          id: string
          stars: number
          store_id: string
          updated_at: string
        }
        Insert: {
          buyer_id: string
          comment?: string | null
          created_at?: string
          id?: string
          stars: number
          store_id: string
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          stars?: number
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_reviews_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_reviews_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          address: string | null
          business_hours: Json | null
          category_id: string | null
          city: string | null
          contact_email: string | null
          contact_name: string | null
          cover_image_url: string | null
          created_at: string
          department: string | null
          description: string | null
          document_dv: string | null
          document_number: string | null
          holiday_hours: Json | null
          id: string
          identification_type_id: string | null
          is_active: boolean
          is_retail: boolean
          is_verified: boolean
          is_wholesale: boolean
          latitude: number | null
          local_address: string | null
          logo_url: string | null
          longitude: number | null
          marketplace_id: string
          min_order_price: number | null
          min_order_weight_kg: number | null
          name: string
          own_delivery: boolean
          own_delivery_collection: string
          own_delivery_fee: number
          phone: string | null
          pickup_group: string | null
          reputation_score: number | null
          slug: string
          store_group_id: string | null
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          address?: string | null
          business_hours?: Json | null
          category_id?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name?: string | null
          cover_image_url?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          document_dv?: string | null
          document_number?: string | null
          holiday_hours?: Json | null
          id?: string
          identification_type_id?: string | null
          is_active?: boolean
          is_retail?: boolean
          is_verified?: boolean
          is_wholesale?: boolean
          latitude?: number | null
          local_address?: string | null
          logo_url?: string | null
          longitude?: number | null
          marketplace_id: string
          min_order_price?: number | null
          min_order_weight_kg?: number | null
          name: string
          own_delivery?: boolean
          own_delivery_collection?: string
          own_delivery_fee?: number
          phone?: string | null
          pickup_group?: string | null
          reputation_score?: number | null
          slug: string
          store_group_id?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          business_hours?: Json | null
          category_id?: string | null
          city?: string | null
          contact_email?: string | null
          contact_name?: string | null
          cover_image_url?: string | null
          created_at?: string
          department?: string | null
          description?: string | null
          document_dv?: string | null
          document_number?: string | null
          holiday_hours?: Json | null
          id?: string
          identification_type_id?: string | null
          is_active?: boolean
          is_retail?: boolean
          is_verified?: boolean
          is_wholesale?: boolean
          latitude?: number | null
          local_address?: string | null
          logo_url?: string | null
          longitude?: number | null
          marketplace_id?: string
          min_order_price?: number | null
          min_order_weight_kg?: number | null
          name?: string
          own_delivery?: boolean
          own_delivery_collection?: string
          own_delivery_fee?: number
          phone?: string | null
          pickup_group?: string | null
          reputation_score?: number | null
          slug?: string
          store_group_id?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stores_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_identification_type_id_fkey"
            columns: ["identification_type_id"]
            isOneToOne: false
            referencedRelation: "identification_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces_detail"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_store_group_id_fkey"
            columns: ["store_group_id"]
            isOneToOne: false
            referencedRelation: "store_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_deactivations: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          lifted_at: string | null
          lifted_by: string | null
          period: string
          reason: string
          until: string | null
          user_id: string
        }
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          period: string
          reason: string
          until?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          lifted_at?: string | null
          lifted_by?: string | null
          period?: string
          reason?: string
          until?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_deactivations_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_deactivations_lifted_by_fkey"
            columns: ["lifted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_deactivations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          max_attempts: number
          new_email: string | null
          phone: string | null
          purpose: string
          request_ip: string | null
          reset_token: string | null
          reset_token_expires_at: string | null
          user_id: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          max_attempts?: number
          new_email?: string | null
          phone?: string | null
          purpose: string
          request_ip?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          max_attempts?: number
          new_email?: string | null
          phone?: string | null
          purpose?: string
          request_ip?: string | null
          reset_token?: string | null
          reset_token_expires_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      whatsapp_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          order_id: string | null
          payout_id: string | null
          seq: number
          status_to: string | null
          store_id: string | null
          store_order_id: string | null
        }
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          order_id?: string | null
          payout_id?: string | null
          seq?: number
          status_to?: string | null
          store_id?: string | null
          store_order_id?: string | null
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          order_id?: string | null
          payout_id?: string | null
          seq?: number
          status_to?: string | null
          store_id?: string | null
          store_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["order_id"]
          },
          {
            foreignKeyName: "whatsapp_events_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: false
            referencedRelation: "payouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_events_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_events_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "orders_detail_view"
            referencedColumns: ["store_order_id"]
          },
          {
            foreignKeyName: "whatsapp_events_store_order_id_fkey"
            columns: ["store_order_id"]
            isOneToOne: false
            referencedRelation: "store_orders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      marketplaces_detail: {
        Row: {
          address: string | null
          city: string | null
          cover_image_url: string | null
          created_at: string | null
          created_by: string | null
          department: string | null
          description: string | null
          id: string | null
          is_active: boolean | null
          latitude: number | null
          logo_url: string | null
          longitude: number | null
          name: string | null
          slug: string | null
          stores: Json | null
          stores_count: number | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "marketplaces_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      orders_detail_view: {
        Row: {
          address_line: string | null
          buyer_id: string | null
          created_at: string | null
          credit_applied: number | null
          delivery_address_id: string | null
          delivery_fee: number | null
          delivery_instructions: string | null
          delivery_mode: string | null
          department: string | null
          discount_total: number | null
          messages_amount: number | null
          municipality: string | null
          neighborhood: string | null
          order_code: string | null
          order_id: string | null
          order_iva_total: number | null
          order_subtotal: number | null
          order_total: number | null
          parent_code: string | null
          payable_until: string | null
          payment_method: string | null
          payment_method_label: string | null
          payment_status: Database["public"]["Enums"]["payment_status"] | null
          platform_commission_amount: number | null
          products: Json | null
          service_commission_amount: number | null
          split_index: number | null
          status: Database["public"]["Enums"]["order_status"] | null
          store_count: number | null
          store_delivery_collection: string | null
          store_delivery_fee: number | null
          store_id: string | null
          store_name: string | null
          store_order_id: string | null
          total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_orders_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      vitrina_productos: {
        Row: {
          catalog_product_id: string | null
          category_name: string | null
          featured_at: string | null
          has_active_offer: boolean | null
          id: string | null
          is_featured: boolean | null
          marketplace_id: string | null
          marketplace_name: string | null
          min_order_qty: number | null
          parent_category_name: string | null
          price_per_unit: number | null
          product_image_url: string | null
          product_name: string | null
          product_search_phonetic: string | null
          product_search_text: string | null
          stock: number | null
          store_id: string | null
          store_name: string | null
          store_slug: string | null
          unit_abbreviation: string | null
          wholesale_min_qty: number | null
        }
        Relationships: [
          {
            foreignKeyName: "store_products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stores_marketplace_id_fkey"
            columns: ["marketplace_id"]
            isOneToOne: false
            referencedRelation: "marketplaces_detail"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_revoke_user_sessions: {
        Args: { p_user_id: string }
        Returns: number
      }
      anonymize_buyer: { Args: { target: string }; Returns: undefined }
      apply_buyer_credit: {
        Args: {
          p_amount: number
          p_buyer: string
          p_by?: string
          p_kind: string
          p_notes?: string
          p_order?: string
          p_refund?: string
        }
        Returns: number
      }
      asignar_codigos_faltantes: { Args: never; Returns: undefined }
      asignar_productos_de_grupo: {
        Args: { p_producto?: string; p_tienda?: string }
        Returns: number
      }
      buscar_productos_parecidos: {
        Args: { p_limite?: number; p_texto: string }
        Returns: {
          catalog_product_id: string
          parecido: number
        }[]
      }
      buyer_credit_balance: { Args: { p_buyer: string }; Returns: number }
      call_app_cron: { Args: { path: string }; Returns: number }
      call_edge_cron: { Args: { fn: string }; Returns: number }
      cancelar_pedido_sin_pagar: {
        Args: {
          p_actor: string
          p_actor_kind: string
          p_avisar?: boolean
          p_canal?: string
          p_order_id: string
          p_reason: string
        }
        Returns: undefined
      }
      clave_fonetica: { Args: { texto: string }; Returns: string }
      copiar_precio_minimo_al_historial: { Args: never; Returns: undefined }
      corregir_cuenta_bancaria: {
        Args: { p_cuenta: string; p_datos: Json; p_nota: string }
        Returns: string
      }
      create_order_refund: { Args: { p: Json }; Returns: string }
      email_registrado_en_auth: { Args: { p_email: string }; Returns: boolean }
      es_lector_de_plataforma: { Args: never; Returns: boolean }
      escalate_overdue_pqrs: { Args: never; Returns: number }
      estado_de_foto: {
        Args: { p: Database["public"]["Tables"]["catalog_products"]["Row"] }
        Returns: string
      }
      estado_de_la_plataforma: {
        Args: never
        Returns: {
          expected_back_at: string
          paused: boolean
          paused_since: string
          public_message: string
          reason: string
        }[]
      }
      expire_unpaid_orders: { Args: never; Returns: number }
      fn_is_store_image_of_member: {
        Args: { p_name: string }
        Returns: boolean
      }
      fn_is_store_member: { Args: { p_store_id: string }; Returns: boolean }
      generar_codigo_producto: { Args: { p_store: string }; Returns: string }
      guardar_categorias: { Args: { p_filas: Json }; Returns: Json }
      has_permission: {
        Args: { action_name: string; module_key: string }
        Returns: boolean
      }
      immutable_unaccent: { Args: { texto: string }; Returns: string }
      inactive_accounts: {
        Args: { p_before: string; p_limit?: number }
        Returns: {
          email: string
          full_name: string
          last_activity: string
          role_name: string
          user_id: string
        }[]
      }
      is_platform_admin: { Args: never; Returns: boolean }
      is_store_member: { Args: { p_store_id: string }; Returns: boolean }
      last_account_activity: { Args: { p_user: string }; Returns: string }
      limpiar_telefonos_repetidos: { Args: never; Returns: number }
      logistics_services_by_day: {
        Args: { p_from: string; p_marketplace?: string; p_to: string }
        Returns: {
          day: string
          marketplace_id: string
          parts_damaged: number
          parts_received: number
          services: number
        }[]
      }
      marcar_dispersion_pagada: {
        Args: { p_actor: string; p_items: string[]; p_payout: string }
        Returns: {
          amount: number
          orders: number
          store_id: string
        }[]
      }
      marcar_prueba_fallida: {
        Args: { p_actor: string; p_item: string }
        Returns: string
      }
      merge_catalog_product: {
        Args: { p_pending: string; p_target: string }
        Returns: number
      }
      payable_until: {
        Args: { o: Database["public"]["Tables"]["orders"]["Row"] }
        Returns: string
      }
      plataforma_en_pausa: { Args: never; Returns: boolean }
      puede_ver_cliente: { Args: { p_client: string }; Returns: boolean }
      puede_ver_direccion: { Args: { p_address: string }; Returns: boolean }
      puede_ver_parte: { Args: { p_store_order: string }; Returns: boolean }
      puede_ver_pedido: { Args: { p_order: string }; Returns: boolean }
      puede_ver_perfil: { Args: { p_profile: string }; Returns: boolean }
      puede_ver_producto_de_pedido: {
        Args: { p_order: string; p_store_product: string }
        Returns: boolean
      }
      refund_to_money: {
        Args: { p_by: string; p_refund: string }
        Returns: undefined
      }
      registrar_devolucion_de_saldo: {
        Args: { p_by: string; p_reference: string; p_request: string }
        Returns: number
      }
      reserve_order_credit: {
        Args: { p_buyer: string; p_order: string }
        Returns: number
      }
      resolver_cambio_de_direccion: {
        Args: {
          p_actor: string
          p_change: string
          p_nota: string
          p_resultado: string
        }
        Returns: string
      }
      revert_store_order_status: {
        Args: {
          p_actor: string
          p_notes: string
          p_store_order_id: string
          p_target_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      tienda_de_producto: { Args: { p_store_product: string }; Returns: string }
      unaccent: { Args: { "": string }; Returns: string }
      vitrina_arbol_categorias: {
        Args: { p_store_id?: string }
        Returns: {
          categoria: string
          subcategoria: string
          total: number
        }[]
      }
      vitrina_categorias: {
        Args: { p_store_id?: string }
        Returns: {
          name: string
          total: number
        }[]
      }
      void_store_charge: {
        Args: { p_by: string; p_notes: string; p_refund: string }
        Returns: undefined
      }
      whatsapp_pedido_de_reserva: {
        Args: { p_order: string; p_store_order: string }
        Returns: string
      }
    }
    Enums: {
      app_language: "es" | "en"
      buyer_type: "retail" | "wholesale"
      cart_item_status: "active" | "pending"
      delivery_status:
        | "available"
        | "assigned"
        | "picked_up"
        | "in_transit"
        | "delivered"
        | "failed"
      invitation_type_enum:
        | "marketplace_member"
        | "store_member"
        | "delivery_user"
        | "admin"
      order_status:
        | "pending"
        | "confirmed"
        | "paid"
        | "packing"
        | "at_collection"
        | "dispatched"
        | "delivered"
        | "cancelled"
        | "returned"
      payment_status:
        | "pending"
        | "processing"
        | "approved"
        | "rejected"
        | "refunded"
        | "disputed"
      stock_movement_type: "entry" | "exit" | "adjustment"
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
      app_language: ["es", "en"],
      buyer_type: ["retail", "wholesale"],
      cart_item_status: ["active", "pending"],
      delivery_status: [
        "available",
        "assigned",
        "picked_up",
        "in_transit",
        "delivered",
        "failed",
      ],
      invitation_type_enum: [
        "marketplace_member",
        "store_member",
        "delivery_user",
        "admin",
      ],
      order_status: [
        "pending",
        "confirmed",
        "paid",
        "packing",
        "at_collection",
        "dispatched",
        "delivered",
        "cancelled",
        "returned",
      ],
      payment_status: [
        "pending",
        "processing",
        "approved",
        "rejected",
        "refunded",
        "disputed",
      ],
      stock_movement_type: ["entry", "exit", "adjustment"],
    },
  },
} as const

