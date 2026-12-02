"""Native Physical Box adapter contract and authentication fences."""

from unittest.mock import create_autospec

from fastapi.testclient import TestClient
from spellbook_core.errors import RequestConflictError
from spellbook_core.mtg.errors import AllocationConflictError, PhysicalBoxNotFoundError
from spellbook_core.mtg.physical_boxes import PhysicalBoxes
from test_auth_account import ACTOR, ORIGIN, TOKEN, Dependencies
from test_linked_devices import BEARER, device_session

from spellbook_api.http.mtg.routes_physical_boxes import BASE, create_physical_box_routes

BOX_ID = "6f107d8b-8f65-4f4e-9834-70b5d4b86612"
MISSING = "6f107d8b-8f65-4f4e-9834-70b5d4b86613"
DETAIL = f"{BASE}/{BOX_ID}"
BOX = {"id": BOX_ID, "name": "Blue", "condition": [{"field": "printedColor", "oneOf": ["blue"]}]}


def test_linked_device_can_resolve_but_cannot_manage_registry() -> None:
    dependencies = Dependencies()
    device_session(dependencies)
    boxes = create_autospec(PhysicalBoxes, instance=True)
    boxes.get.side_effect = lambda actor, box_id: BOX if box_id == BOX_ID else None
    dependencies.app.include_router(create_physical_box_routes(dependencies.auth, boxes, ORIGIN))
    with TestClient(dependencies.app) as client:
        assert client.get(DETAIL).status_code == 401
        response = client.get(DETAIL, headers=BEARER)
        assert response.status_code == 200
        assert response.json() == BOX
        assert response.headers["Cache-Control"] == "private, no-store"
        boxes.get.assert_awaited_once_with(ACTOR, BOX_ID)
        missing = client.get(f"{BASE}/{MISSING}", headers=BEARER)
        assert missing.status_code == 404
        assert missing.json() == {"message": "Physical Box not found", "status": 404}
        assert missing.headers["Cache-Control"] == "private, no-store"
        assert client.get(f"{BASE}/invalid", headers=BEARER).status_code == 400
        for method, path in (("GET", BASE), ("POST", BASE), ("PATCH", DETAIL)):
            response = client.request(method, path, headers=BEARER, json={"name": "New"})
            assert response.status_code == 403
            assert response.json()["kind"] == "DeviceSessionForbidden"
    boxes.list.assert_not_awaited()
    boxes.create.assert_not_awaited()
    boxes.update.assert_not_awaited()


def test_cookie_owner_writes_require_origin_and_scope_inputs() -> None:
    dependencies = Dependencies()
    boxes = create_autospec(PhysicalBoxes, instance=True)
    boxes.list.return_value = [BOX]
    boxes.create.return_value = {**BOX, "condition": None}
    boxes.update.return_value = {**BOX, "condition": None}
    dependencies.app.include_router(create_physical_box_routes(dependencies.auth, boxes, ORIGIN))
    with TestClient(dependencies.app, base_url=ORIGIN) as client:
        client.cookies.set("spellbook_session", TOKEN)
        assert client.get(BASE).json() == [BOX]
        assert client.post(BASE, json={"name": "Blue"}).status_code == 403
        headers = {"Origin": ORIGIN}
        response = client.post(BASE, json={"name": "Blue", "id": BOX_ID}, headers=headers)
        assert response.status_code == 400
        boxes.create.assert_not_awaited()
        created = client.post(BASE, json={"name": "Blue", "requestId": BOX_ID}, headers=headers)
        assert created.status_code == 201
        assert created.json() == {**BOX, "condition": None}
        boxes.create.assert_awaited_once_with(ACTOR, "Blue", BOX_ID)
        updated = client.patch(DETAIL, json={"condition": None}, headers=headers)
        assert updated.status_code == 200
        boxes.update.assert_awaited_once_with(ACTOR, BOX_ID, {"condition": None})


ENTRY_ID = "8c0b8a4e-1d1f-4c38-9a8e-3f0e5d6c7b21"
ALLOCATIONS = f"/api/v1/mtg/inventory/{ENTRY_ID}/physical-allocations"
SUMMARY = {
    "entryId": ENTRY_ID,
    "ownedQuantity": 4,
    "allocatedQuantity": 3,
    "unallocatedQuantity": 1,
    "allocations": [{"boxId": BOX_ID, "boxName": "Blue", "quantity": 3}],
}
RELOCATION = {"requestId": MISSING, "entryId": ENTRY_ID, "toBoxId": BOX_ID, "quantity": 3}


def test_allocation_routes_are_owner_only_and_private() -> None:
    dependencies = Dependencies()
    device_session(dependencies)
    boxes = create_autospec(PhysicalBoxes, instance=True)
    dependencies.app.include_router(create_physical_box_routes(dependencies.auth, boxes, ORIGIN))
    with TestClient(dependencies.app) as client:
        for method, path in (
            ("GET", f"{DETAIL}/contents"),
            ("GET", ALLOCATIONS),
            ("POST", f"{BASE}/relocations"),
        ):
            response = client.request(method, path, headers=BEARER, json=RELOCATION)
            assert response.status_code == 403
            assert response.json()["kind"] == "DeviceSessionForbidden"
            assert response.headers["Cache-Control"] == "private, no-store"
    boxes.list_box_contents.assert_not_awaited()
    boxes.list_entry_allocations.assert_not_awaited()
    boxes.relocate.assert_not_awaited()


def test_allocation_routes_forward_inputs_and_map_failures() -> None:
    dependencies = Dependencies()
    boxes = create_autospec(PhysicalBoxes, instance=True)
    contents = {"box": BOX, "totalQuantity": 0, "items": []}
    boxes.list_box_contents.return_value = contents
    boxes.list_entry_allocations.side_effect = [
        SUMMARY,
        PhysicalBoxNotFoundError("Inventory entry not found"),
    ]
    acknowledgement = {**RELOCATION, "fromBoxId": None, "entry": SUMMARY}
    boxes.relocate.side_effect = [
        acknowledgement,
        AllocationConflictError("Not enough copies at the source to relocate", 1, 3),
        RequestConflictError("requestId has already been used for a different relocation"),
    ]
    dependencies.app.include_router(create_physical_box_routes(dependencies.auth, boxes, ORIGIN))
    with TestClient(dependencies.app, base_url=ORIGIN) as client:
        client.cookies.set("spellbook_session", TOKEN)
        response = client.get(f"{DETAIL}/contents")
        assert response.json() == contents
        assert response.headers["Cache-Control"] == "private, no-store"
        boxes.list_box_contents.assert_awaited_once_with(ACTOR, BOX_ID)
        response = client.get(ALLOCATIONS)
        assert response.json() == SUMMARY
        assert response.headers["Cache-Control"] == "private, no-store"
        assert client.get(ALLOCATIONS).json() == {
            "kind": "NotFound",
            "message": "Inventory entry not found",
            "status": 404,
        }
        headers = {"Origin": ORIGIN}
        path = f"{BASE}/relocations"
        assert client.post(path, json=RELOCATION).status_code == 403
        assert (
            client.post(path, json={**RELOCATION, "extra": 1}, headers=headers).status_code == 400
        )
        response = client.post(path, json=RELOCATION, headers=headers)
        assert response.status_code == 200
        assert response.json() == acknowledgement
        boxes.relocate.assert_awaited_once_with(
            ACTOR,
            request_id=MISSING,
            entry_id=ENTRY_ID,
            from_box_id=None,
            to_box_id=BOX_ID,
            quantity=3,
        )
        conflict = client.post(path, json=RELOCATION, headers=headers)
        assert conflict.status_code == 409
        assert conflict.json() == {
            "kind": "AllocationConflict",
            "message": "Not enough copies at the source to relocate",
            "allocatedQuantity": 1,
            "requestedQuantity": 3,
            "status": 409,
        }
        replay = client.post(path, json=RELOCATION, headers=headers)
        assert replay.status_code == 409
        assert replay.json()["kind"] == "RequestConflict"
