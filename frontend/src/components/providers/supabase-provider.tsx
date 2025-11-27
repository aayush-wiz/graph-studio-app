'use client'

// Compatibility shim: legacy imports expect a "supabase-provider".
// We forward to the current auth provider to avoid IDE errors.
export { AuthProvider, useAuth } from './auth-provider'

