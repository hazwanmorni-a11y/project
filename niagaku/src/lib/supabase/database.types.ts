export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          business_id: string | null;
          created_at: string;
          id: number;
          metadata: NonNullable<Json>;
          target_id: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          business_id?: string | null;
          created_at?: string;
          id?: never;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          business_id?: string | null;
          created_at?: string;
          id?: never;
          metadata?: NonNullable<Json>;
          target_id?: string | null;
          target_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_log_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      blackout_dates: {
        Row: {
          business_id: string;
          created_at: string;
          date: string;
          id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          date: string;
          id?: string;
          reason?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          date?: string;
          id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "blackout_dates_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blackout_dates_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_counters: {
        Row: {
          business_id: string;
          last_seq: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          last_seq?: number;
        };
        Update: {
          business_id?: string;
          last_seq?: number;
        };
        Relationships: [
          {
            foreignKeyName: "booking_counters_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_counters_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_status_events: {
        Row: {
          actor_id: string | null;
          booking_id: string;
          business_id: string;
          created_at: string;
          from_status: Database["public"]["Enums"]["booking_status"] | null;
          id: number;
          note: string | null;
          to_status: Database["public"]["Enums"]["booking_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          booking_id: string;
          business_id: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["booking_status"] | null;
          id?: never;
          note?: string | null;
          to_status: Database["public"]["Enums"]["booking_status"];
        };
        Update: {
          actor_id?: string | null;
          booking_id?: string;
          business_id?: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["booking_status"] | null;
          id?: never;
          note?: string | null;
          to_status?: Database["public"]["Enums"]["booking_status"];
        };
        Relationships: [
          {
            foreignKeyName: "booking_status_events_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_status_events_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "booking_status_events_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      bookings: {
        Row: {
          blocked_until: string;
          booking_date: string;
          booking_no: string;
          buffer_minutes: number;
          business_id: string;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_name: string;
          customer_phone: string;
          duration_minutes: number;
          end_at: string;
          id: string;
          member_id: string;
          notes: string | null;
          price_cents: number;
          reschedule_count: number;
          seq: number;
          service_id: string | null;
          service_name: string;
          source: string;
          start_at: string;
          status: Database["public"]["Enums"]["booking_status"];
          status_changed_at: string;
          token: string;
          updated_at: string;
          booking_json: Json | null;
        };
        ComputedFields: "booking_json";
        Insert: {
          blocked_until: string;
          booking_date: string;
          booking_no: string;
          buffer_minutes?: number;
          business_id: string;
          created_at?: string;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_name: string;
          customer_phone: string;
          duration_minutes: number;
          end_at: string;
          id?: string;
          member_id: string;
          notes?: string | null;
          price_cents: number;
          reschedule_count?: number;
          seq: number;
          service_id?: string | null;
          service_name: string;
          source?: string;
          start_at: string;
          status?: Database["public"]["Enums"]["booking_status"];
          status_changed_at?: string;
          token: string;
          updated_at?: string;
        };
        Update: {
          blocked_until?: string;
          booking_date?: string;
          booking_no?: string;
          buffer_minutes?: number;
          business_id?: string;
          created_at?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          customer_name?: string;
          customer_phone?: string;
          duration_minutes?: number;
          end_at?: string;
          id?: string;
          member_id?: string;
          notes?: string | null;
          price_cents?: number;
          reschedule_count?: number;
          seq?: number;
          service_id?: string | null;
          service_name?: string;
          source?: string;
          start_at?: string;
          status?: Database["public"]["Enums"]["booking_status"];
          status_changed_at?: string;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookings_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bookings_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
        ];
      };
      business_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          business_id: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          revoked_at: string | null;
          role: Database["public"]["Enums"]["member_role"];
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id: string;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["member_role"];
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id?: string;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["member_role"];
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_invites_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_invites_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      business_members: {
        Row: {
          business_id: string;
          created_at: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      businesses: {
        Row: {
          address: string | null;
          allow_asap: boolean;
          auto_confirm_bookings: boolean;
          booking_change_cutoff_minutes: number;
          booking_horizon_days: number;
          booking_lead_minutes: number;
          booking_step_minutes: number;
          category: Database["public"]["Enums"]["business_category"];
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          is_public: boolean;
          logo_url: string | null;
          mode: Database["public"]["Enums"]["business_mode"];
          name: string;
          opening_hours: NonNullable<Json>;
          order_prefix: string;
          slug: string;
          timezone: string;
          updated_at: string;
          whatsapp_number: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          allow_asap?: boolean;
          auto_confirm_bookings?: boolean;
          booking_change_cutoff_minutes?: number;
          booking_horizon_days?: number;
          booking_lead_minutes?: number;
          booking_step_minutes?: number;
          category: Database["public"]["Enums"]["business_category"];
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_public?: boolean;
          logo_url?: string | null;
          mode?: Database["public"]["Enums"]["business_mode"];
          name: string;
          opening_hours?: NonNullable<Json>;
          order_prefix: string;
          slug: string;
          timezone?: string;
          updated_at?: string;
          whatsapp_number: string;
        };
        Update: {
          address?: string | null;
          allow_asap?: boolean;
          auto_confirm_bookings?: boolean;
          booking_change_cutoff_minutes?: number;
          booking_horizon_days?: number;
          booking_lead_minutes?: number;
          booking_step_minutes?: number;
          category?: Database["public"]["Enums"]["business_category"];
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_public?: boolean;
          logo_url?: string | null;
          mode?: Database["public"]["Enums"]["business_mode"];
          name?: string;
          opening_hours?: NonNullable<Json>;
          order_prefix?: string;
          slug?: string;
          timezone?: string;
          updated_at?: string;
          whatsapp_number?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          business_id: string;
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "categories_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "categories_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      order_counters: {
        Row: {
          business_id: string;
          last_seq: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          last_seq?: number;
        };
        Update: {
          business_id?: string;
          last_seq?: number;
        };
        Relationships: [
          {
            foreignKeyName: "order_counters_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_counters_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      order_status_events: {
        Row: {
          actor_id: string | null;
          business_id: string;
          created_at: string;
          from_status: Database["public"]["Enums"]["order_status"] | null;
          id: number;
          order_id: string;
          to_status: Database["public"]["Enums"]["order_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          business_id: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: never;
          order_id: string;
          to_status: Database["public"]["Enums"]["order_status"];
        };
        Update: {
          actor_id?: string | null;
          business_id?: string;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: never;
          order_id?: string;
          to_status?: Database["public"]["Enums"]["order_status"];
        };
        Relationships: [
          {
            foreignKeyName: "order_status_events_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_status_events_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_status_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          address: string | null;
          business_id: string;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_name: string;
          customer_phone: string;
          fulfilment: Database["public"]["Enums"]["fulfilment_type"];
          id: string;
          item_count: number;
          items: NonNullable<Json>;
          notes: string | null;
          order_date: string;
          order_no: string;
          scheduled_for: string | null;
          seq: number;
          status: Database["public"]["Enums"]["order_status"];
          status_changed_at: string;
          subtotal_cents: number;
          token: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          business_id: string;
          created_at?: string;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_name: string;
          customer_phone: string;
          fulfilment: Database["public"]["Enums"]["fulfilment_type"];
          id?: string;
          item_count: number;
          items: NonNullable<Json>;
          notes?: string | null;
          order_date: string;
          order_no: string;
          scheduled_for?: string | null;
          seq: number;
          status?: Database["public"]["Enums"]["order_status"];
          status_changed_at?: string;
          subtotal_cents: number;
          token: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          business_id?: string;
          created_at?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          customer_name?: string;
          customer_phone?: string;
          fulfilment?: Database["public"]["Enums"]["fulfilment_type"];
          id?: string;
          item_count?: number;
          items?: NonNullable<Json>;
          notes?: string | null;
          order_date?: string;
          order_no?: string;
          scheduled_for?: string | null;
          seq?: number;
          status?: Database["public"]["Enums"]["order_status"];
          status_changed_at?: string;
          subtotal_cents?: number;
          token?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      product_options: {
        Row: {
          business_id: string;
          choices: NonNullable<Json>;
          created_at: string;
          group_name: string;
          id: string;
          max_choices: number;
          product_id: string;
          required: boolean;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          choices: NonNullable<Json>;
          created_at?: string;
          group_name: string;
          id?: string;
          max_choices?: number;
          product_id: string;
          required?: boolean;
          sort_order?: number;
        };
        Update: {
          business_id?: string;
          choices?: NonNullable<Json>;
          created_at?: string;
          group_name?: string;
          id?: string;
          max_choices?: number;
          product_id?: string;
          required?: boolean;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_options_product_id_business_id_fkey";
            columns: ["product_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      products: {
        Row: {
          archived_at: string | null;
          business_id: string;
          category_id: string | null;
          created_at: string;
          daily_limit: number | null;
          description: string | null;
          id: string;
          image_url: string | null;
          is_available: boolean;
          name: string;
          price_cents: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          business_id: string;
          category_id?: string | null;
          created_at?: string;
          daily_limit?: number | null;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          name: string;
          price_cents: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          business_id?: string;
          category_id?: string | null;
          created_at?: string;
          daily_limit?: number | null;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          is_available?: boolean;
          name?: string;
          price_cents?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "products_category_id_business_id_fkey";
            columns: ["category_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          id: string;
          locale: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string | null;
          id: string;
          locale?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          id?: string;
          locale?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scheduled_messages: {
        Row: {
          booking_id: string | null;
          business_id: string;
          channel: string;
          created_at: string;
          id: string;
          order_id: string | null;
          payload: NonNullable<Json>;
          send_at: string;
          sent_at: string | null;
          sent_by: string | null;
          status: Database["public"]["Enums"]["message_status"];
          template_key: string;
          to_phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          booking_id?: string | null;
          business_id: string;
          channel?: string;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          payload?: NonNullable<Json>;
          send_at: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          template_key: string;
          to_phone: string;
          updated_at?: string;
        };
        Update: {
          booking_id?: string | null;
          business_id?: string;
          channel?: string;
          created_at?: string;
          id?: string;
          order_id?: string | null;
          payload?: NonNullable<Json>;
          send_at?: string;
          sent_at?: string | null;
          sent_by?: string | null;
          status?: Database["public"]["Enums"]["message_status"];
          template_key?: string;
          to_phone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scheduled_messages_booking_id_fkey";
            columns: ["booking_id"];
            isOneToOne: false;
            referencedRelation: "bookings";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_messages_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_messages_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scheduled_messages_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          archived_at: string | null;
          buffer_minutes: number;
          business_id: string;
          created_at: string;
          description: string | null;
          duration_minutes: number;
          id: string;
          is_active: boolean;
          name: string;
          price_cents: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          buffer_minutes?: number;
          business_id: string;
          created_at?: string;
          description?: string | null;
          duration_minutes: number;
          id?: string;
          is_active?: boolean;
          name: string;
          price_cents?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          buffer_minutes?: number;
          business_id?: string;
          created_at?: string;
          description?: string | null;
          duration_minutes?: number;
          id?: string;
          is_active?: boolean;
          name?: string;
          price_cents?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "services_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      slot_rules: {
        Row: {
          business_id: string;
          created_at: string;
          cutoff_days_before: number;
          cutoff_time: string | null;
          end_time: string;
          id: string;
          lead_minutes: number;
          max_orders_per_slot: number;
          slot_minutes: number;
          start_time: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          cutoff_days_before?: number;
          cutoff_time?: string | null;
          end_time: string;
          id?: string;
          lead_minutes?: number;
          max_orders_per_slot?: number;
          slot_minutes?: number;
          start_time: string;
          weekday: number;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          cutoff_days_before?: number;
          cutoff_time?: string | null;
          end_time?: string;
          id?: string;
          lead_minutes?: number;
          max_orders_per_slot?: number;
          slot_minutes?: number;
          start_time?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "slot_rules_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "slot_rules_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "public_businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_availability: {
        Row: {
          business_id: string;
          created_at: string;
          end_time: string;
          id: string;
          start_time: string;
          user_id: string;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          end_time: string;
          id?: string;
          start_time: string;
          user_id: string;
          weekday: number;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          end_time?: string;
          id?: string;
          start_time?: string;
          user_id?: string;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "staff_availability_business_id_user_id_fkey";
            columns: ["business_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "business_members";
            referencedColumns: ["business_id", "user_id"];
          },
        ];
      };
    };
    Views: {
      public_businesses: {
        Row: {
          address: string | null;
          category: Database["public"]["Enums"]["business_category"];
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          logo_url: string | null;
          name: string;
          opening_hours: NonNullable<Json>;
          slug: string;
          timezone: string;
          whatsapp_number: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          category?: Database["public"]["Enums"]["business_category"] | null;
          currency?: Database["public"]["Enums"]["currency_code"] | null;
          id?: string | null;
          logo_url?: string | null;
          name?: string | null;
          opening_hours?: Json | null;
          slug?: string | null;
          timezone?: string | null;
          whatsapp_number?: string | null;
        };
        Update: {
          address?: string | null;
          category?: Database["public"]["Enums"]["business_category"] | null;
          currency?: Database["public"]["Enums"]["currency_code"] | null;
          id?: string | null;
          logo_url?: string | null;
          name?: string | null;
          opening_hours?: Json | null;
          slug?: string | null;
          timezone?: string | null;
          whatsapp_number?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string };
      booking_json: {
        Args: {
          p_booking: Omit<
            Database["public"]["Tables"]["bookings"]["Row"],
            Database["public"]["Tables"]["bookings"]["ComputedFields"]
          >;
        };
        Returns: Json;
      };
      booking_slots: {
        Args: {
          p_business_id: string;
          p_date: string;
          p_exclude_booking?: string;
          p_member_id?: string;
          p_service_id: string;
        };
        Returns: {
          member_id: string;
          start_at: string;
        }[];
      };
      cancel_booking_by_token: { Args: { p_token: string }; Returns: Json };
      change_booking_status: {
        Args: { p_booking_id: string; p_status: Database["public"]["Enums"]["booking_status"] };
        Returns: undefined;
      };
      change_order_status: {
        Args: { p_order_id: string; p_status: Database["public"]["Enums"]["order_status"] };
        Returns: undefined;
      };
      create_booking: { Args: { p_payload: Json; p_slug: string }; Returns: Json };
      create_booking_admin: { Args: { p_business_id: string; p_payload: Json }; Returns: Json };
      create_business: {
        Args: {
          p_address?: string;
          p_category: Database["public"]["Enums"]["business_category"];
          p_currency?: Database["public"]["Enums"]["currency_code"];
          p_is_public?: boolean;
          p_name: string;
          p_opening_hours?: Json;
          p_slug: string;
          p_timezone?: string;
          p_whatsapp_number: string;
        };
        Returns: string;
      };
      create_invite: { Args: { p_business_id: string; p_email: string }; Returns: string };
      default_order_prefix: { Args: { p_name: string }; Returns: string };
      get_booking_by_token: { Args: { p_token: string }; Returns: Json };
      get_booking_options: { Args: { p_slug: string }; Returns: Json };
      get_booking_slots: {
        Args: { p_date: string; p_member_id?: string; p_service_id: string; p_slug: string };
        Returns: Json;
      };
      get_invite: {
        Args: { p_token: string };
        Returns: {
          business_name: string;
          email: string;
          status: string;
        }[];
      };
      get_order_by_token: { Args: { p_token: string }; Returns: Json };
      get_pickup_slots: { Args: { p_days?: number; p_from: string; p_slug: string }; Returns: Json };
      get_prep_summary: { Args: { p_business_id: string; p_date: string }; Returns: Json };
      get_public_catalog: { Args: { p_slug: string }; Returns: Json };
      hhmm_to_minutes: { Args: { p_value: string }; Returns: number };
      insert_booking: {
        Args: {
          p_business: Omit<
            Database["public"]["Tables"]["businesses"]["Row"],
            Database["public"]["Tables"]["businesses"]["ComputedFields"]
          >;
          p_member: string;
          p_name: string;
          p_notes: string;
          p_phone: string;
          p_service: Omit<
            Database["public"]["Tables"]["services"]["Row"],
            Database["public"]["Tables"]["services"]["ComputedFields"]
          >;
          p_source: string;
          p_start: string;
          p_status: Database["public"]["Enums"]["booking_status"];
        };
        Returns: {
          blocked_until: string;
          booking_date: string;
          booking_no: string;
          buffer_minutes: number;
          business_id: string;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_name: string;
          customer_phone: string;
          duration_minutes: number;
          end_at: string;
          id: string;
          member_id: string;
          notes: string | null;
          price_cents: number;
          reschedule_count: number;
          seq: number;
          service_id: string | null;
          service_name: string;
          source: string;
          start_at: string;
          status: Database["public"]["Enums"]["booking_status"];
          status_changed_at: string;
          token: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "bookings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      is_blackout: { Args: { p_business_id: string; p_date: string }; Returns: boolean };
      is_member: { Args: { p_business_id: string }; Returns: boolean };
      is_open_at: { Args: { p_at: string; p_hours: Json; p_tz: string }; Returns: boolean };
      is_owner: { Args: { p_business_id: string }; Returns: boolean };
      is_slug_available: { Args: { p_slug: string }; Returns: boolean };
      is_valid_timezone: { Args: { tz: string }; Returns: boolean };
      list_team: {
        Args: { p_business_id: string };
        Returns: {
          email: string;
          full_name: string;
          joined_at: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        }[];
      };
      local_date: { Args: { p_at: string; p_tz: string }; Returns: string };
      local_ts: { Args: { p_date: string; p_time: string; p_tz: string }; Returns: string };
      mark_message_sent: { Args: { p_message_id: string }; Returns: undefined };
      member_display_name: { Args: { p_user_id: string }; Returns: string };
      pickup_slots: {
        Args: { p_business_id: string; p_days: number; p_from: string };
        Returns: {
          capacity: number;
          orderable: boolean;
          slot_end: string;
          slot_start: string;
          taken: number;
        }[];
      };
      place_order: { Args: { p_payload: Json; p_slug: string }; Returns: Json };
      remove_member: { Args: { p_business_id: string; p_user_id: string }; Returns: undefined };
      reorder_categories: { Args: { p_business_id: string; p_ids: string[] }; Returns: undefined };
      reorder_products: { Args: { p_business_id: string; p_ids: string[] }; Returns: undefined };
      reschedule_booking: {
        Args: { p_booking_id: string; p_member_id?: string; p_start: string };
        Returns: undefined;
      };
      reschedule_booking_by_token: { Args: { p_start: string; p_token: string }; Returns: Json };
      revoke_invite: { Args: { p_invite_id: string }; Returns: undefined };
      save_product: { Args: { p_business_id: string; p_options: Json; p_product: Json }; Returns: string };
      set_product_availability: { Args: { p_available: boolean; p_product_id: string }; Returns: undefined };
      shares_business_with: { Args: { p_user_id: string }; Returns: boolean };
      skip_message: { Args: { p_message_id: string }; Returns: undefined };
      try_uuid: { Args: { p_value: string }; Returns: string };
      units_sold: { Args: { p_business_id: string; p_date: string; p_product_id: string }; Returns: number };
      upsert_message: {
        Args: {
          p_booking_id: string;
          p_business_id: string;
          p_order_id: string;
          p_payload: Json;
          p_send_at: string;
          p_template: string;
          p_to: string;
        };
        Returns: undefined;
      };
      valid_option_choices: { Args: { p_choices: Json }; Returns: boolean };
      write_audit: {
        Args: {
          p_action: string;
          p_business_id: string;
          p_metadata?: Json;
          p_target_id?: string;
          p_target_type?: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      booking_status: "pending" | "confirmed" | "completed" | "no_show" | "cancelled";
      business_category:
        "food" | "cafe" | "barber_salon" | "tailor" | "tutor" | "home_services" | "retail" | "other";
      business_mode: "orders" | "appointments" | "both";
      currency_code: "BND" | "SGD" | "MYR";
      fulfilment_type: "pickup" | "delivery";
      member_role: "owner" | "staff";
      message_status: "queued" | "sent" | "failed" | "skipped";
      order_status: "new" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      booking_status: ["pending", "confirmed", "completed", "no_show", "cancelled"],
      business_category: [
        "food",
        "cafe",
        "barber_salon",
        "tailor",
        "tutor",
        "home_services",
        "retail",
        "other",
      ],
      business_mode: ["orders", "appointments", "both"],
      currency_code: ["BND", "SGD", "MYR"],
      fulfilment_type: ["pickup", "delivery"],
      member_role: ["owner", "staff"],
      message_status: ["queued", "sent", "failed", "skipped"],
      order_status: ["new", "confirmed", "preparing", "ready", "completed", "cancelled"],
    },
  },
} as const;
