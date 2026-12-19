from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/.env, resolved from this file so it works no matter where uvicorn/pytest is started from
ENV_FILE = Path(__file__).resolve().parents[1] / ".env"

_WEAK_SECRETS = {"", "dev-secret", "change-me", "changeme", "secret"}


class Settings(BaseSettings):
    # --- App ---
    app_name: str = "PetroSense AI Backend"
    env: str = "development"  # development | production
    log_level: str = "INFO"

    # --- Database (Neon PostgreSQL) ---
    database_url: str

    # --- Auth (used from Phase 7) ---
    jwt_secret: str = "dev-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 480  # one 8-hour shift
    allow_signup: bool = True  # new accounts are always operators
    # First manager account, created on startup if it does not exist yet.
    manager_email: str = ""
    manager_password: str = ""
    # Local databases only: creates demo@petrosense.ai, whose password is public in this repo.
    seed_demo_user: bool = False

    # --- CORS ---
    cors_origins: str = "http://localhost:5173"

    # --- Email alerts (used from Phase 6) ---
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""  # 16-character Gmail App Password
    alert_email_to: str = ""  # comma-separated recipients
    alert_dedupe_window_seconds: int = 300  # 5-minute duplicate alert window

    # --- Startup behaviour ---
    seed_on_startup: bool = True
    # Live simulator: one reading per asset per second into DATABASE_URL. Off by default.
    simulator_enabled: bool = False

    model_config = SettingsConfigDict(env_file=str(ENV_FILE), extra="ignore")

    @model_validator(mode="after")
    def _check_production_secrets(self) -> "Settings":
        if self.env.lower() == "production":
            if self.jwt_secret in _WEAK_SECRETS or len(self.jwt_secret) < 32:
                raise ValueError(
                    "JWT_SECRET must be set to a random value of at least 32 characters when ENV=production"
                )
            if self.seed_demo_user:
                raise ValueError("SEED_DEMO_USER must be false when ENV=production: its password is public")
        if self.manager_password and len(self.manager_password) < 8:
            raise ValueError("MANAGER_PASSWORD must have at least 8 characters")
        return self

    @property
    def normalized_database_url(self) -> str:
        # Ensure SQLAlchemy uses psycopg (v3) driver if a standard postgres:// URL is provided
        url = self.database_url
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        if url.startswith("postgresql://") and "+psycopg" not in url:
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def alert_recipients(self) -> list[str]:
        return [e.strip() for e in self.alert_email_to.split(",") if e.strip()]


settings = Settings()
