import { createClient } from '@supabase/supabase-js';

// Set these in a .env file (see .env.example). When they are missing the app
// runs in "demo mode" with sample data kept in the browser's localStorage.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && anonKey ? createClient(url, anonKey) : null;
