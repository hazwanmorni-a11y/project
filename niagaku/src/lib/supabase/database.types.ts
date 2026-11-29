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
          category: Database["public"]["Enums"]["business_category"];
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          is_public: boolean;
          logo_url: string | null;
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
          category: Database["public"]["Enums"]["business_category"];
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_public?: boolean;
          logo_url?: string | null;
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
          category?: Database["public"]["Enums"]["business_category"];
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_public?: boolean;
          logo_url?: string | null;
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
      change_order_status: {
        Args: { p_order_id: string; p_status: Database["public"]["Enums"]["order_status"] };
        Returns: undefined;
      };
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
      get_invite: {
        Args: { p_token: string };
        Returns: {
          business_name: string;
          email: string;
          status: string;
        }[];
      };
      get_order_by_token: { Args: { p_token: string }; Returns: Json };
      get_public_catalog: { Args: { p_slug: string }; Returns: Json };
      hhmm_to_minutes: { Args: { p_value: string }; Returns: number };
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
      place_order: { Args: { p_payload: Json; p_slug: string }; Returns: Json };
      remove_member: { Args: { p_business_id: string; p_user_id: string }; Returns: undefined };
      reorder_categories: { Args: { p_business_id: string; p_ids: string[] }; Returns: undefined };
      reorder_products: { Args: { p_business_id: string; p_ids: string[] }; Returns: undefined };
      revoke_invite: { Args: { p_invite_id: string }; Returns: undefined };
      save_product: { Args: { p_business_id: string; p_options: Json; p_product: Json }; Returns: string };
      set_product_availability: { Args: { p_available: boolean; p_product_id: string }; Returns: undefined };
      shares_business_with: { Args: { p_user_id: string }; Returns: boolean };
      try_uuid: { Args: { p_value: string }; Returns: string };
      units_sold: { Args: { p_business_id: string; p_date: string; p_product_id: string }; Returns: number };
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
      business_category:
        "food" | "cafe" | "barber_salon" | "tailor" | "tutor" | "home_services" | "retail" | "other";
      currency_code: "BND" | "SGD" | "MYR";
      fulfilment_type: "pickup" | "delivery";
      member_role: "owner" | "staff";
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
      currency_code: ["BND", "SGD", "MYR"],
      fulfilment_type: ["pickup", "delivery"],
      member_role: ["owner", "staff"],
      order_status: ["new", "confirmed", "preparing", "ready", "completed", "cancelled"],
    },
  },
} as const;
