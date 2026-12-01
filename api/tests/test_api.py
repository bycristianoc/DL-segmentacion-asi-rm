"""Pruebas de los endpoints básicos."""
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_carga_el_ensamble(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "models": 3, "mode": "2.5d", "encoder": "resnet18"}


def test_lista_de_ejemplos(client):
    ids = [e["id"] for e in client.get("/examples").json()]
    assert "SIJ_3" in ids and len(ids) == 3


def test_cors_solo_para_el_frontend(client):
    ok = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert ok.headers.get("access-control-allow-origin") == "http://localhost:3000"
    otro = client.get("/health", headers={"Origin": "https://ejemplo.invalid"})
    assert "access-control-allow-origin" not in otro.headers
