export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      charge_lines: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          description: string;
          id: string;
          journey_id: string;
          leg_id: string | null;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency?: string;
          description: string;
          id?: string;
          journey_id: string;
          leg_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          description?: string;
          id?: string;
          journey_id?: string;
          leg_id?: string | null;
        };
        Relationships: [];
      };
      device_push_tokens: {
        Row: {
          fcm_token: string;
          id: string;
          platform: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          fcm_token: string;
          id?: string;
          platform: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          fcm_token?: string;
          id?: string;
          platform?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      customer_requests: {
        Row: {
          admin_notes: string | null;
          created_at: string;
          fulfilled_at: string | null;
          fulfilled_leg_id: string | null;
          id: string;
          journey_id: string;
          payload: Json;
          request_type: string;
          requested_by: string;
          status: Database["public"]["Enums"]["request_status"];
        };
        Insert: {
          admin_notes?: string | null;
          created_at?: string;
          fulfilled_at?: string | null;
          fulfilled_leg_id?: string | null;
          id?: string;
          journey_id: string;
          payload?: Json;
          request_type: string;
          requested_by: string;
          status?: Database["public"]["Enums"]["request_status"];
        };
        Update: {
          admin_notes?: string | null;
          created_at?: string;
          fulfilled_at?: string | null;
          fulfilled_leg_id?: string | null;
          id?: string;
          journey_id?: string;
          payload?: Json;
          request_type?: string;
          requested_by?: string;
          status?: Database["public"]["Enums"]["request_status"];
        };
        Relationships: [];
      };
      driver_profiles: {
        Row: {
          home_country: Database["public"]["Enums"]["country_code"] | null;
          id: string;
          is_on_duty: boolean;
          license_number: string | null;
        };
        Insert: {
          home_country?: Database["public"]["Enums"]["country_code"] | null;
          id: string;
          is_on_duty?: boolean;
          license_number?: string | null;
        };
        Update: {
          home_country?: Database["public"]["Enums"]["country_code"] | null;
          id?: string;
          is_on_duty?: boolean;
          license_number?: string | null;
        };
        Relationships: [];
      };
      driver_positions: {
        Row: {
          accuracy_meters: number | null;
          lat: number;
          leg_id: string | null;
          lng: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          accuracy_meters?: number | null;
          lat: number;
          leg_id?: string | null;
          lng: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          accuracy_meters?: number | null;
          lat?: number;
          leg_id?: string | null;
          lng?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      flights: {
        Row: {
          actual_arrival: string | null;
          airline: string | null;
          arrival_airport: string | null;
          created_at: string;
          departure_airport: string | null;
          estimated_arrival: string | null;
          estimated_departure: string | null;
          flight_number: string;
          flight_status: string;
          id: string;
          journey_id: string;
          last_synced_at: string | null;
          pickup_buffer_minutes: number;
          scheduled_arrival: string | null;
          scheduled_departure: string | null;
        };
        Insert: {
          actual_arrival?: string | null;
          airline?: string | null;
          arrival_airport?: string | null;
          created_at?: string;
          departure_airport?: string | null;
          estimated_arrival?: string | null;
          estimated_departure?: string | null;
          flight_number: string;
          flight_status?: string;
          id?: string;
          journey_id: string;
          last_synced_at?: string | null;
          pickup_buffer_minutes?: number;
          scheduled_arrival?: string | null;
          scheduled_departure?: string | null;
        };
        Update: {
          actual_arrival?: string | null;
          airline?: string | null;
          arrival_airport?: string | null;
          created_at?: string;
          departure_airport?: string | null;
          estimated_arrival?: string | null;
          estimated_departure?: string | null;
          flight_number?: string;
          flight_status?: string;
          id?: string;
          journey_id?: string;
          last_synced_at?: string | null;
          pickup_buffer_minutes?: number;
          scheduled_arrival?: string | null;
          scheduled_departure?: string | null;
        };
        Relationships: [];
      };
      journeys: {
        Row: {
          country: Database["public"]["Enums"]["country_code"];
          created_at: string;
          created_by: string | null;
          customer_id: string;
          external_reference: string | null;
          external_source: string | null;
          id: string;
          invoice_status: Database["public"]["Enums"]["invoice_status"];
          notes: string | null;
          reference_code: string | null;
          status: Database["public"]["Enums"]["journey_status"];
          trip_end: string | null;
          trip_start: string | null;
          updated_at: string;
        };
        Insert: {
          country: Database["public"]["Enums"]["country_code"];
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          external_reference?: string | null;
          external_source?: string | null;
          id?: string;
          invoice_status?: Database["public"]["Enums"]["invoice_status"];
          notes?: string | null;
          reference_code?: string | null;
          status?: Database["public"]["Enums"]["journey_status"];
          trip_end?: string | null;
          trip_start?: string | null;
          updated_at?: string;
        };
        Update: {
          country?: Database["public"]["Enums"]["country_code"];
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          external_reference?: string | null;
          external_source?: string | null;
          id?: string;
          invoice_status?: Database["public"]["Enums"]["invoice_status"];
          notes?: string | null;
          reference_code?: string | null;
          status?: Database["public"]["Enums"]["journey_status"];
          trip_end?: string | null;
          trip_start?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      integration_bookings: {
        Row: {
          created_at: string;
          id: string;
          journey_id: string;
          source: string;
          source_invoice_id: string;
          source_payload: Json | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          journey_id: string;
          source: string;
          source_invoice_id: string;
          source_payload?: Json | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          journey_id?: string;
          source?: string;
          source_invoice_id?: string;
          source_payload?: Json | null;
        };
        Relationships: [];
      };
      leg_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string | null;
          driver_id: string;
          id: string;
          leg_id: string;
          vehicle_id: string;
        };
        Insert: {
          assigned_at?: string;
          assigned_by?: string | null;
          driver_id: string;
          id?: string;
          leg_id: string;
          vehicle_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string | null;
          driver_id?: string;
          id?: string;
          leg_id?: string;
          vehicle_id?: string;
        };
        Relationships: [];
      };
      legs: {
        Row: {
          created_at: string;
          dropoff_address: string;
          dropoff_lat: number | null;
          dropoff_lng: number | null;
          id: string;
          journey_id: string;
          leg_type: Database["public"]["Enums"]["leg_type"];
          notes: string | null;
          pickup_address: string;
          pickup_lat: number | null;
          pickup_lng: number | null;
          scheduled_at: string;
          sequence: number;
          status: Database["public"]["Enums"]["leg_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          dropoff_address: string;
          dropoff_lat?: number | null;
          dropoff_lng?: number | null;
          id?: string;
          journey_id: string;
          leg_type: Database["public"]["Enums"]["leg_type"];
          notes?: string | null;
          pickup_address: string;
          pickup_lat?: number | null;
          pickup_lng?: number | null;
          scheduled_at: string;
          sequence: number;
          status?: Database["public"]["Enums"]["leg_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          dropoff_address?: string;
          dropoff_lat?: number | null;
          dropoff_lng?: number | null;
          id?: string;
          journey_id?: string;
          leg_type?: Database["public"]["Enums"]["leg_type"];
          notes?: string | null;
          pickup_address?: string;
          pickup_lat?: number | null;
          pickup_lng?: number | null;
          scheduled_at?: string;
          sequence?: number;
          status?: Database["public"]["Enums"]["leg_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          phone: string | null;
          role: Database["public"]["Enums"]["user_role"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name: string;
          id: string;
          phone?: string | null;
          role: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          phone?: string | null;
          role?: Database["public"]["Enums"]["user_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      vehicles: {
        Row: {
          capacity: number;
          country: Database["public"]["Enums"]["country_code"];
          created_at: string;
          id: string;
          is_active: boolean;
          make_model: string;
          registration: string;
        };
        Insert: {
          capacity?: number;
          country: Database["public"]["Enums"]["country_code"];
          created_at?: string;
          id?: string;
          is_active?: boolean;
          make_model: string;
          registration: string;
        };
        Update: {
          capacity?: number;
          country?: Database["public"]["Enums"]["country_code"];
          created_at?: string;
          id?: string;
          is_active?: boolean;
          make_model?: string;
          registration?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      driver_update_leg_status: {
        Args: {
          p_leg_id: string;
          p_status: Database["public"]["Enums"]["leg_status"];
        };
        Returns: undefined;
      };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_customer: { Args: Record<string, never>; Returns: boolean };
      is_driver: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      country_code: "GB" | "SA";
      invoice_status: "draft" | "finalized" | "invoiced";
      journey_status:
        | "draft"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled";
      leg_status:
        | "scheduled"
        | "driver_assigned"
        | "en_route_to_pickup"
        | "arrived"
        | "passenger_on_board"
        | "completed"
        | "cancelled"
        | "no_show";
      leg_type:
        | "airport_to_hotel"
        | "hotel_to_hotel"
        | "hotel_to_airport"
        | "extra";
      request_status: "pending" | "approved" | "rejected";
      user_role: "super_admin" | "admin" | "accountant" | "customer" | "driver";
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];

export type Enums<T extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][T];
