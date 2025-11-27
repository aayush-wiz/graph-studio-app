from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # App
    project_name: str = Field(default="Graph Studio API")
    cors_origins: list[str] = Field(default_factory=lambda: ["*"])

    # Supabase
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str | None = None

    # OpenRouter
    openrouter_api_key: str
    openrouter_base_url: str = Field(default="https://openrouter.ai/api/v1")

    # Google OAuth
    google_client_id: str | None = Field(default=None, description="Google OAuth client id")
    google_client_secret: str | None = Field(default=None, description="Google OAuth client secret")
    google_redirect_uri: str | None = Field(
        default=None,
        description="Callback URL for Google OAuth, e.g. http://localhost:8000/api/google/auth/callback",
    )
    frontend_base_url: str = Field(
        default="http://localhost:3001",
        description="Frontend base URL used for post-auth redirect",
    )


settings = Settings()  # type: ignore[arg-type]
