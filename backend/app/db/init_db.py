from sqlalchemy import select, text
from app.db.base import Base
from app.db.session import engine, SessionLocal
import app.models  # noqa: F401  # Register all models with Base.metadata
from app.models.shop import Shop


def _ensure_measurement_custom_label_column() -> None:
    """Idempotently ensure measurements.custom_label exists on existing DBs."""
    with engine.begin() as conn:
        if engine.dialect.name == "postgresql":
            conn.execute(
                text(
                    "ALTER TABLE measurements "
                    "ADD COLUMN IF NOT EXISTS custom_label VARCHAR(50)"
                )
            )
        elif engine.dialect.name == "sqlite":
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(measurements)")).all()
            }
            if cols and "custom_label" not in cols:
                conn.execute(
                    text("ALTER TABLE measurements ADD COLUMN custom_label VARCHAR(50)")
                )


def init_db():
    # On Postgres/Neon, avoid running 6+ metadata DDL queries on every Vercel cold start
    # once the schema has already been initialized.
    if engine.dialect.name == "postgresql":
        with engine.connect() as conn:
            exists = conn.execute(
                text("SELECT to_regclass('public.shop_settings')")
            ).scalar()
            if exists is not None:
                _ensure_measurement_custom_label_column()
                return

    Base.metadata.create_all(bind=engine)
    _ensure_measurement_custom_label_column()
    with SessionLocal() as db:
        statement = select(Shop).where(
            Shop.slug == "ls-interiors",
            Shop.is_active.is_(True),
        )
        shop = db.scalar(statement)
        if shop is None:
            shop = Shop(
                name="LS Interiors",
                slug="ls-interiors",
                is_active=True,
            )
            db.add(shop)
            db.commit()
