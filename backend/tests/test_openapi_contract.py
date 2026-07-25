from fastapi.testclient import TestClient

from app.main import create_app


def test_openapi_uses_the_stable_error_response_schema():
    schema = create_app().openapi()

    error_schema = schema["components"]["schemas"]["ErrorResponse"]
    assert set(error_schema["required"]) == {"code", "detail"}

    config_responses = schema["paths"]["/config/nodes/{node_name}"]["patch"][
        "responses"
    ]
    assert {"403", "404", "409", "422"}.issubset(config_responses)

    conflict_schema = config_responses["409"]["content"]["application/json"]["schema"]
    assert conflict_schema == {"$ref": "#/components/schemas/ErrorResponse"}


def test_openapi_documents_node_gateway_failures():
    schema = create_app().openapi()
    responses = schema["paths"]["/control/nodes/{node_name}/reboot"]["post"][
        "responses"
    ]

    assert {"403", "404", "409", "422", "502", "503"}.issubset(responses)


def test_openapi_description_is_a_string():
    schema = create_app().openapi()

    assert isinstance(schema["info"]["description"], str)


def test_api_documentation_uses_proxy_safe_relative_urls():
    app = create_app()
    response = TestClient(app).get("/docs")

    assert response.status_code == 200
    assert "url: './openapi.json'" in response.text
    assert app.openapi()["servers"] == [
        {
            "url": ".",
            "description": "Current Node Hub API (direct or proxied)",
        }
    ]


def test_backup_routes_have_a_top_level_resource_path():
    paths = create_app().openapi()["paths"]

    assert "/backups" in paths
    assert "/backups/export" in paths
    assert "/scheduling/backups" not in paths
