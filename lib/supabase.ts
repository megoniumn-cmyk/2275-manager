// lib/supabase.ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

const globalForSupabase = globalThis as typeof globalThis & {
  __supabaseClient?: SupabaseClient;
};

export const supabase: SupabaseClient =
  globalForSupabase.__supabaseClient ??
  createClient(supabaseUrl, supabaseAnonKey);

if (!globalForSupabase.__supabaseClient) {
  globalForSupabase.__supabaseClient = supabase;
}