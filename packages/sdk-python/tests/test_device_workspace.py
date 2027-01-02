import unittest
from unittest.mock import patch
from uuid import UUID

import httpx2

from lusor import Lusor, LusorApiError, LusorError

_WORKSPACE = UUID(int=1)


class DeviceWorkspaceTest(unittest.TestCase):
    def make_sdk(
        self, *responses: int, retry_after: str | None = None
    ) -> Lusor:
        self.me_statuses = iter(responses)
        self.paths: list[str] = []

        def respond(request: httpx2.Request) -> httpx2.Response:
            self.paths.append(request.url.path)
            self.assertEqual(request.method, "GET")
            if request.url.path == "/v1/me":
                status = next(self.me_statuses)
                if status == 200:
                    return httpx2.Response(
                        status, json={"data": {"workspaceId": str(_WORKSPACE)}}
                    )
                headers = {} if retry_after is None else {"Retry-After": retry_after}
                return httpx2.Response(
                    status, headers=headers, json={"error": "fixture"}
                )
            self.assertEqual(
                request.url.path, f"/v1/workspaces/{_WORKSPACE}/devices/fixture/apps"
            )
            return httpx2.Response(200, json={"apps": []})

        sdk = Lusor(api_key="fixture", base_url="https://example.invalid")
        sdk._rest._httpx_args.update(
            transport=httpx2.MockTransport(respond), trust_env=False
        )
        self.addCleanup(sdk._rest.get_httpx_client().close)
        return sdk

    def test_transient_workspace_lookup_is_retried_and_cached(self) -> None:
        for status in (408, 429, 502, 503, 504):
            with self.subTest(status=status), patch("lusor._client.time.sleep") as sleep:
                sdk = self.make_sdk(status, 200)
                self.assertEqual(sdk.device("fixture").list_apps().apps, [])
                self.assertEqual(sdk.device("fixture").list_apps().apps, [])
                self.assertEqual(
                    self.paths,
                    ["/v1/me"] * 2
                    + [f"/v1/workspaces/{_WORKSPACE}/devices/fixture/apps"] * 2,
                )
                sleep.assert_called_once_with(1.0)

    def test_workspace_lookup_honors_retry_after(self) -> None:
        sdk = self.make_sdk(429, 200, retry_after="3")
        with patch("lusor._client.time.sleep") as sleep:
            self.assertEqual(sdk.device("fixture").list_apps().apps, [])
        self.assertEqual(self.paths.count("/v1/me"), 2)
        sleep.assert_called_once_with(3.0)

    def test_workspace_lookup_does_not_retry_permanent_error(self) -> None:
        sdk = self.make_sdk(401)
        with patch("lusor._client.time.sleep") as sleep:
            with self.assertRaises(LusorApiError) as error:
                sdk.device("fixture").list_apps()
        self.assertEqual(error.exception.status_code, 401)
        self.assertEqual(self.paths, ["/v1/me"])
        sleep.assert_not_called()

    def test_workspace_lookup_limits_retries(self) -> None:
        sdk = self.make_sdk(503, 503, 503)
        with patch("lusor._client.time.sleep") as sleep:
            with self.assertRaises(LusorApiError) as error:
                sdk.device("fixture").list_apps()
        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(self.paths, ["/v1/me"] * 3)
        self.assertEqual([call.args for call in sleep.call_args_list], [(1.0,), (2.0,)])

    def make_sdk_with_me_payloads(self, *payloads: object) -> Lusor:
        self.me_payloads = iter(payloads)
        self.paths: list[str] = []

        def respond(request: httpx2.Request) -> httpx2.Response:
            self.paths.append(request.url.path)
            self.assertEqual(request.method, "GET")
            if request.url.path == "/v1/me":
                return httpx2.Response(200, json=next(self.me_payloads))
            self.assertEqual(
                request.url.path, f"/v1/workspaces/{_WORKSPACE}/devices/fixture/apps"
            )
            return httpx2.Response(200, json={"apps": []})

        sdk = Lusor(api_key="fixture", base_url="https://example.invalid")
        sdk._rest._httpx_args.update(
            transport=httpx2.MockTransport(respond), trust_env=False
        )
        self.addCleanup(sdk._rest.get_httpx_client().close)
        return sdk

    def test_explicit_workspace_skips_lookup(self) -> None:
        sdk = self.make_sdk()
        self.assertEqual(
            sdk.device("fixture", workspace_id=_WORKSPACE).list_apps().apps, []
        )
        self.assertEqual(
            self.paths, [f"/v1/workspaces/{_WORKSPACE}/devices/fixture/apps"]
        )

    def test_malformed_workspace_lookup_envelope_raises_lusor_error(self) -> None:
        payloads = (
            {"data": None},
            {"data": []},
            {"data": "bad"},
            {"data": {}},
            {"data": {"workspaceId": None}},
            {"data": {"workspaceId": ""}},
            [],
        )
        for payload in payloads:
            with self.subTest(payload=payload):
                sdk = self.make_sdk_with_me_payloads(payload)
                device = sdk.device("fixture")
                with self.assertRaisesRegex(LusorError, "named none"):
                    device.list_apps()
                self.assertIsNone(device._workspace_id)
                self.assertIsNone(sdk._workspace_id)
                self.assertEqual(self.paths, ["/v1/me"])

    def test_invalid_workspace_id_raises_lusor_error(self) -> None:
        bad_ids = ("not-a-uuid", "   ", 123, True, ["x"])
        for bad_id in bad_ids:
            with self.subTest(workspace_id=bad_id):
                sdk = self.make_sdk_with_me_payloads(
                    {"data": {"workspaceId": bad_id}}
                )
                device = sdk.device("fixture")
                with self.assertRaises(LusorError):
                    device.list_apps()
                self.assertIsNone(device._workspace_id)
                self.assertIsNone(sdk._workspace_id)
                self.assertEqual(self.paths, ["/v1/me"])

    def test_workspace_lookup_recovers_after_malformed_response(self) -> None:
        sdk = self.make_sdk_with_me_payloads(
            {"data": None},
            {"data": {"workspaceId": str(_WORKSPACE)}},
        )
        device = sdk.device("fixture")
        with self.assertRaisesRegex(LusorError, "named none"):
            device.list_apps()
        self.assertEqual(device.list_apps().apps, [])
        self.assertEqual(device.list_apps().apps, [])
        self.assertEqual(
            self.paths,
            ["/v1/me", "/v1/me"]
            + [f"/v1/workspaces/{_WORKSPACE}/devices/fixture/apps"] * 2,
        )
