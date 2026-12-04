import os

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.auth import hash_password
from app.database import Base, get_db
from app.main import app
from app.models import User
from app.rate_limit import auth_rate_limiter


@pytest.fixture()
def db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(db_session):
    auth_rate_limiter.reset()

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def seed_users(db_session):
    admin = User(
        full_name="Admin User",
        email="admin@example.com",
        password_hash=hash_password("Admin@123"),
        role="admin",
    )
    pm = User(
        full_name="PM One",
        email="pm@example.com",
        password_hash=hash_password("Manager@123"),
        role="project_manager",
    )
    pm2 = User(
        full_name="PM Two",
        email="pm2@example.com",
        password_hash=hash_password("Manager@123"),
        role="project_manager",
    )
    dev1 = User(
        full_name="Dev One",
        email="dev1@example.com",
        password_hash=hash_password("Dev@12345"),
        role="developer",
    )
    dev2 = User(
        full_name="Dev Two",
        email="dev2@example.com",
        password_hash=hash_password("Dev@12345"),
        role="developer",
    )
    db_session.add_all([admin, pm, pm2, dev1, dev2])
    db_session.commit()
    for user in (admin, pm, pm2, dev1, dev2):
        db_session.refresh(user)
    return {"admin": admin, "pm": pm, "pm2": pm2, "dev1": dev1, "dev2": dev2}


def auth_header(client: TestClient, email: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
