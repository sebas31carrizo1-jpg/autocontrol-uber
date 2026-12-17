export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
export type Database = {
  public: {
    Tables: {
      drivers: {
        Row: { id: string; name: string; active: boolean; notes: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; name: string; active?: boolean; notes?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; name?: string; active?: boolean; notes?: string | null; created_at?: string; updated_at?: string };
        Relationships: [];
      };
      settings: {
        Row: { id: string; vehicle_name: string; hourly_rate: number; currency: string; updated_at: string };
        Insert: { id?: string; vehicle_name?: string; hourly_rate?: number; currency?: string; updated_at?: string };
        Update: { id?: string; vehicle_name?: string; hourly_rate?: number; currency?: string; updated_at?: string };
        Relationships: [];
      };
      rentals: {
        Row: { id: string; driver_id: string; started_at: string; ended_at: string; hourly_rate: number; hours: number | null; total_amount: number | null; notes: string | null; created_at: string; updated_at: string };
        Insert: { id?: string; driver_id: string; started_at: string; ended_at: string; hourly_rate: number; notes?: string | null; created_at?: string; updated_at?: string };
        Update: { id?: string; driver_id?: string; started_at?: string; ended_at?: string; hourly_rate?: number; notes?: string | null; created_at?: string; updated_at?: string };
        Relationships: [{ foreignKeyName: 'rentals_driver_id_fkey'; columns: ['driver_id']; isOneToOne: false; referencedRelation: 'drivers'; referencedColumns: ['id'] }];
      };
      payments: {
        Row: { id: string; driver_id: string; amount: number; paid_at: string; payment_method: string; notes: string | null; created_at: string };
        Insert: { id?: string; driver_id: string; amount: number; paid_at?: string; payment_method?: string; notes?: string | null; created_at?: string };
        Update: { id?: string; driver_id?: string; amount?: number; paid_at?: string; payment_method?: string; notes?: string | null; created_at?: string };
        Relationships: [{ foreignKeyName: 'payments_driver_id_fkey'; columns: ['driver_id']; isOneToOne: false; referencedRelation: 'drivers'; referencedColumns: ['id'] }];
      };
      expenses: {
        Row: { id: string; category: string; description: string; amount: number; incurred_at: string; payment_method: string | null; notes: string | null; created_at: string };
        Insert: { id?: string; category: string; description: string; amount: number; incurred_at?: string; payment_method?: string | null; notes?: string | null; created_at?: string };
        Update: { id?: string; category?: string; description?: string; amount?: number; incurred_at?: string; payment_method?: string | null; notes?: string | null; created_at?: string };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};