import concurrent.futures
from email import policy
from email.parser import BytesParser
import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from http.cookiejar import CookieJar


API = os.environ.get("ARVES_AUDIT_API_URL", "http://127.0.0.1:8004")
PASSWORD = "ArvesAudit!2026"
NEW_PASSWORD = "ArvesReset!2026"


def request(method, path, body=None, cookie=None, origin=None):
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = f"arves_refresh={cookie}"
    if origin:
        headers["Origin"] = origin
    req = urllib.request.Request(f"{API}{path}", data=None if body is None else json.dumps(body).encode(), headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=10) as response:
            return response.status, json.loads(response.read().decode() or "{}"), response.headers
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read().decode() or "{}"), error.headers


def main():
    email = f"phase9-live-{uuid.uuid4().hex[:10]}@example.com"
    status, _, _ = request("POST", "/api/auth/signup", {"full_name": "Phase Nine Live", "email": email, "password": PASSWORD})
    assert status == 201, status

    jar = CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    login = opener.open(urllib.request.Request(f"{API}/api/auth/login", data=json.dumps({"email": email, "password": PASSWORD, "remember_me": True}).encode(), headers={"Content-Type": "application/json"}, method="POST"))
    assert login.status == 200
    remember_cookie = next(cookie for cookie in jar if cookie.name == "arves_refresh")
    old_token = remember_cookie.value
    refresh = opener.open(urllib.request.Request(f"{API}/api/auth/refresh", method="POST"))
    assert refresh.status == 200
    status, _, _ = request("POST", "/api/auth/refresh", cookie=old_token)
    reuse_status = status
    status, _, _ = request("POST", "/api/auth/refresh", cookie=next(cookie.value for cookie in jar if cookie.name == "arves_refresh"))
    family_after_reuse = status

    request("POST", "/api/auth/forgot-password", {"email": email})
    capture_path = os.environ["ARVES_SMTP_CAPTURE_FILE"]
    for _ in range(20):
        if os.path.exists(capture_path):
            break
        time.sleep(0.1)
    email_body = BytesParser(policy=policy.default).parsebytes(open(capture_path, "rb").read()).get_content()
    token = re.search(r"reset-password\?token=([A-Za-z0-9_-]+)", email_body).group(1)
    reset_status, _, _ = request("POST", "/api/auth/reset-password", {"token": token, "new_password": NEW_PASSWORD})
    replay_status, _, _ = request("POST", "/api/auth/reset-password", {"token": token, "new_password": NEW_PASSWORD})
    old_login_status, _, _ = request("POST", "/api/auth/login", {"email": email, "password": PASSWORD})
    new_login_status, _, _ = request("POST", "/api/auth/login", {"email": email, "password": NEW_PASSWORD})

    logout_jar = CookieJar()
    logout_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(logout_jar))
    logout_opener.open(urllib.request.Request(f"{API}/api/auth/login", data=json.dumps({"email": email, "password": NEW_PASSWORD}).encode(), headers={"Content-Type": "application/json"}, method="POST"))
    logout_opener.open(urllib.request.Request(f"{API}/api/auth/logout", method="POST"))
    logout_refresh = None
    try:
        logout_opener.open(urllib.request.Request(f"{API}/api/auth/refresh", method="POST"))
    except urllib.error.HTTPError as error:
        logout_refresh = error.code

    concurrency_jar = CookieJar()
    concurrency_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(concurrency_jar))
    concurrency_opener.open(urllib.request.Request(f"{API}/api/auth/login", data=json.dumps({"email": email, "password": NEW_PASSWORD}).encode(), headers={"Content-Type": "application/json"}, method="POST"))
    concurrent_token = next(cookie.value for cookie in concurrency_jar if cookie.name == "arves_refresh")
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        concurrent_statuses = sorted(pool.map(lambda _: request("POST", "/api/auth/refresh", cookie=concurrent_token)[0], range(2)))

    normal_jar = CookieJar()
    normal_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(normal_jar))
    normal_opener.open(urllib.request.Request(f"{API}/api/auth/login", data=json.dumps({"email": email, "password": NEW_PASSWORD, "remember_me": False}).encode(), headers={"Content-Type": "application/json"}, method="POST"))
    normal_cookie = next(cookie for cookie in normal_jar if cookie.name == "arves_refresh")
    rate_statuses = [request("POST", "/api/auth/login", {"email": email, "password": "wrong"})[0] for _ in range(11)]
    csrf_status = request("POST", "/api/auth/refresh", origin="http://evil.example")[0]
    set_cookie = " ".join(login.headers.get_all("Set-Cookie") or [])
    print(json.dumps({"remember_cookie_persistent": remember_cookie.expires is not None, "normal_cookie_session": normal_cookie.expires is None, "cookie_has_httponly": "httponly" in set_cookie.lower(), "cookie_has_samesite_lax": "samesite=lax" in set_cookie.lower(), "reuse_status": reuse_status, "family_after_reuse": family_after_reuse, "reset_status": reset_status, "replay_status": replay_status, "old_login_status": old_login_status, "new_login_status": new_login_status, "logout_refresh_status": logout_refresh, "concurrent_refresh_statuses": concurrent_statuses, "rate_limit_last_status": rate_statuses[-1], "csrf_status": csrf_status, "email_captured": bool(token)}))


if __name__ == "__main__":
    main()
