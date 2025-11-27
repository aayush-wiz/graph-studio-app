from __future__ import annotations

from functools import lru_cache

from supabase import Client, create_client

from app.core.settings import settings


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    api_key = settings.supabase_service_role_key or settings.supabase_anon_key
    if not api_key:
        raise RuntimeError("Supabase API key is not configured.")
    return create_client(settings.supabase_url, api_key)


@lru_cache(maxsize=1)
def get_supabase_anon_client() -> Client:
    if not settings.supabase_anon_key:
        raise RuntimeError("Supabase anon key is not configured.")
    return create_client(settings.supabase_url, settings.supabase_anon_key)


@lru_cache(maxsize=1)
def get_supabase_service_client() -> Client:
    if not settings.supabase_service_role_key:
        raise RuntimeError("Supabase service role key is not configured.")
    return create_client(settings.supabase_url, settings.supabase_service_role_key)
