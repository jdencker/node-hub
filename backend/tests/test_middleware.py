from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.middleware import AppHeaderMiddleware

TOKEN = "test-token"  # the test owns its own token

app = FastAPI()
app.add_middleware(AppHeaderMiddleware, expected=TOKEN)


@app.post("/m")
def mutate():
    return {"ok": True}


@app.get("/r")
def read():
    return {"ok": True}


client = TestClient(app)


def test_mutation_without_header_is_403():
    response = client.post("/m")

    assert response.status_code == 403
    assert response.json() == {
        "code": "FORBIDDEN",
        "detail": "Forbidden",
    }


def test_mutation_with_header_passes():
    assert client.post("/m", headers={"X-App-Client": TOKEN}).status_code != 403


def test_read_without_header_is_200():
    assert client.get("/r").status_code == 200
