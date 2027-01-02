import unittest
from unittest.mock import patch

import httpx2

from lusor import Lusor, LusorTimeoutError


class RetryAfterZeroTest(unittest.TestCase):
    """RFC 9110 allows Retry-After: 0 for an immediate retry; _read() must not treat 0.0 as missing."""

    def make_sdk(self, respond) -> Lusor:
        sdk = Lusor(api_key="fixture", base_url="https://example.invalid")
        sdk._rest._httpx_args.update(
            transport=httpx2.MockTransport(respond), trust_env=False
        )
        self.addCleanup(sdk._rest.get_httpx_client().close)
        return sdk

    def test_zero_retry_after_retries_immediately_without_sleeping(self) -> None:
        for status in (429, 503):
            for header_value in ("0", "0.0", "-5"):
                with self.subTest(status=status, retry_after=header_value):
                    attempts = 0

                    def respond(request: httpx2.Request) -> httpx2.Response:
                        nonlocal attempts
                        attempts += 1
                        if attempts == 1:
                            return httpx2.Response(
                                status,
                                headers={"Retry-After": header_value},
                                json={"error": "rate_limited"},
                            )
                        return httpx2.Response(
                            200,
                            json={
                                "success": True,
                                "status": "completed",
                                "expiresAt": None,
                                "recordingUrl": "",
                                "error": None,
                            },
                        )

                    sdk = self.make_sdk(respond)
                    with patch("lusor._client.time.sleep") as sleep:
                        result = sdk.get_agent_status("task-1")
                    self.assertEqual(result.status, "completed")
                    self.assertEqual(attempts, 2)
                    sleep.assert_not_called()

    def test_zero_retry_after_under_short_deadline_succeeds(self) -> None:
        """With 0.4s left before the wait deadline, Retry-After: 0 must retry instead of timing out."""
        get_attempts = 0

        def respond(request: httpx2.Request) -> httpx2.Response:
            nonlocal get_attempts
            if request.method == "POST":
                return httpx2.Response(
                    202,
                    json={"success": True, "id": "task-1", "url": "app://settings"},
                )
            get_attempts += 1
            if get_attempts == 1:
                return httpx2.Response(
                    429,
                    headers={"Retry-After": "0"},
                    json={"error": "rate_limited"},
                )
            return httpx2.Response(
                200,
                json={
                    "success": True,
                    "status": "completed",
                    "expiresAt": None,
                    "recordingUrl": "",
                    "error": None,
                },
            )

        sdk = self.make_sdk(respond)
        # deadline = 100.0 + 1.0 = 101.0; on the 429 retry check, monotonic() is 100.6 (0.4s left).
        ticks = iter([100.0, 100.1, 100.6, 100.7])
        with (
            patch("lusor._client.time.monotonic", side_effect=lambda: next(ticks)),
            patch("lusor._client.time.sleep") as sleep,
        ):
            result = sdk.agent("fixture", timeout=1.0)
        self.assertEqual(result.status, "completed")
        self.assertEqual(get_attempts, 2)
        sleep.assert_not_called()

    def test_zero_retry_after_past_deadline_still_times_out(self) -> None:
        get_attempts = 0

        def respond(request: httpx2.Request) -> httpx2.Response:
            nonlocal get_attempts
            if request.method == "POST":
                return httpx2.Response(
                    202,
                    json={"success": True, "id": "task-1", "url": "app://settings"},
                )
            get_attempts += 1
            return httpx2.Response(
                429,
                headers={"Retry-After": "0"},
                json={"error": "rate_limited"},
            )

        sdk = self.make_sdk(respond)
        # deadline = 100.0 + 1.0 = 101.0; after the first GET, monotonic() is 101.0 (expired).
        ticks = iter([100.0, 100.5, 101.0])
        with (
            patch("lusor._client.time.monotonic", side_effect=lambda: next(ticks)),
            patch("lusor._client.time.sleep") as sleep,
            self.assertRaises(LusorTimeoutError),
        ):
            sdk.agent("fixture", timeout=1.0)
        self.assertEqual(get_attempts, 1)
        sleep.assert_not_called()

    def test_positive_and_unparseable_retry_after_keep_existing_delays(self) -> None:
        for header, expected_sleep in (({"Retry-After": "3"}, 3.0), ({"Retry-After": "bad"}, 1.0)):
            with self.subTest(header=header):
                attempts = 0

                def respond(request: httpx2.Request) -> httpx2.Response:
                    nonlocal attempts
                    attempts += 1
                    if attempts == 1:
                        return httpx2.Response(
                            503, headers=header, json={"error": "unavailable"}
                        )
                    return httpx2.Response(
                        200,
                        json={
                            "success": True,
                            "status": "completed",
                            "expiresAt": None,
                            "recordingUrl": "",
                            "error": None,
                        },
                    )

                sdk = self.make_sdk(respond)
                with patch("lusor._client.time.sleep") as sleep:
                    result = sdk.get_agent_status("task-1")
                self.assertEqual(result.status, "completed")
                self.assertEqual(attempts, 2)
                sleep.assert_called_once_with(expected_sleep)


if __name__ == "__main__":
    unittest.main()
