import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface SocietyFlat {
  id: string;
  flat_no: string;
  floor_no: number;
  resident_name: string;
  whatsapp_phone: string;
  monthly_dues: number;
}

export interface MaintenanceBill {
  id: string;
  created_at: string;
  flat_no: string;
  billing_month: string;
  amount: number;
  status: 'PENDING' | 'PAID';
  payment_mode: string | null;
  receipt_no: string | null;
  paid_at: string | null;
}

export interface SocietyComplaint {
  id: string;
  created_at: string;
  flat_no: string;
  category: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
}
