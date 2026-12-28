"""Opens the app on a virtual Android phone, walks through it, and fails if a price or a crash shows up. Pictures go to shots/."""
import json, re, subprocess, sys, time, urllib.request
import websocket
APP, bad = "online.forexnerds.app", []
def sh(*a): return subprocess.run(["adb", *a], capture_output=True, text=True, errors="replace").stdout
def shot(n): open(f"shots/android-{n}.png", "wb").write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
def start(): sh("shell", "am", "force-stop", APP); sh("shell", "am", "start", "-W", "-n", APP + "/.MainActivity"); time.sleep(4)
def js(code):
    """Runs code in the page the app is showing"""
    for _ in range(8):
        try:
            pid = sh("shell", "pidof", APP).strip()
            sh("forward", "tcp:9222", f"localabstract:webview_devtools_remote_{pid}")
            page = next(p for p in json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5)) if p["type"] == "page")
            ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=20, suppress_origin=True)
            ws.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {"expression": code, "awaitPromise": True, "returnByValue": True, "userGesture": True}}))
            while (r := json.loads(ws.recv())).get("id") != 1: pass
            ws.close(); return r["result"]["result"].get("value")
        except Exception as e: err = e; time.sleep(2)
    print("page not reachable:", err); return None
def until(code, secs=40):
    end = time.time() + secs
    while time.time() < end:
        if js(code): return True
        time.sleep(2)
    return False
def check(n):
    text = js("location.href + '\\n' + document.body.innerText") or ""; shot(n)
    print("==", n, text[:160].replace("\n", " | "), flush=True)
    bad.extend(f"{n}: {l}" for l in text.split("\n") if re.search(r"UGX \d|Get access|Get Nerd Pro|Renew|Mobile Money", l) and "account, 1%" not in l)
    if js("!!window.FNApp") is not True: bad.append(n + ": app-mode.js didn't run")
    return text

for _ in range(20):                                   # the virtual phone needs a moment to get online
    if "1 received" in sh("shell", "ping", "-c1", "-W2", "8.8.8.8") or "200" in sh("shell", "curl", "-sI", "https://forexnerds.online"): break
    time.sleep(2)
start()
if not until("document.body?.innerText.includes('Trade with clarity') && document.readyState === 'complete'"): bad.append("home page didn't show")
time.sleep(4); check("home")
js("document.querySelector('.float-card--bottom')?.click()"); time.sleep(3); shot("signals")
for page in ["index.html?pay=1", "academy.html", "alerts.html", "account.html"]:
    js(f"location.href = '/{page}'"); time.sleep(3); until("document.readyState === 'complete'"); time.sleep(4)
    check(re.sub(r"\W.*", "", page) + ("-pay" if "pay" in page else ""))
print("google button:", js("(() => { const b = document.querySelector('#googleBtn'); b.click(); return b.offsetParent !== null })()")); time.sleep(12); shot("google")
print("in front:", re.findall(r"mCurrentFocus=.*", sh("shell", "dumpsys", "window")))
sh("shell", "input", "keyevent", "4"); time.sleep(4); shot("google-closed"); print("message:", js("document.querySelector('#authMsg').textContent"))
sh("shell", "input", "keyevent", "4"); time.sleep(4); print("after Back:", js("location.href"))
js("location.href = '/index.html'"); time.sleep(8)
js("document.querySelector('[data-link=openAccount]').click()"); time.sleep(6); shot("broker"); print("broker link opens:", re.findall(r"mCurrentFocus=.*", sh("shell", "dumpsys", "window")))
sh("shell", "cmd", "uimode", "night", "yes"); start(); time.sleep(12); shot("dark")
sh("shell", "cmd", "connectivity", "airplane-mode", "enable"); time.sleep(3); start(); time.sleep(4); shot("offline")
sh("shell", "cmd", "connectivity", "airplane-mode", "disable")
if not until("document.body?.innerText.includes('Trade with clarity')", 60): bad.append("didn't reopen once back online"); shot("online")
crash = sh("logcat", "-d", "-b", "crash"); print(crash[-3000:])
if APP in crash: bad.append("the app crashed")
print("PROBLEMS:", bad); sys.exit(bool(bad))
