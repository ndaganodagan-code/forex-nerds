"""Opens the app on a virtual Android phone, walks through it, and fails if a price or a crash shows up. Pictures go to shots/."""
import re, subprocess, sys, time
bad = []
def sh(*a): return subprocess.run(["adb", *a], capture_output=True, text=True, errors="replace").stdout
def shot(n): open(f"shots/android-{n}.png", "wb").write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
def nodes():
    for _ in range(4):
        sh("shell", "uiautomator", "dump", "/sdcard/u.xml"); x = sh("shell", "cat", "/sdcard/u.xml")
        if "<node" in x: break
        time.sleep(3)
    return [(m[1] or m[2], [int(v) for v in re.findall(r"\d+", m[3])]) for m in re.finditer(r'<node[^>]*? text="([^"]*)"[^>]*?content-desc="([^"]*)"[^>]*?bounds="([^"]*)"', x)]
def look(n):
    ns = nodes(); words = [t for t, _ in ns if t]; shot(n)
    print("==", n, len(words), words[:25], flush=True)
    for t in words:
        if re.search(r"UGX [\d]|Get access|Get Nerd Pro|Renew|Mobile Money", t) and "account, 1%" not in t: bad.append(f"{n}: {t}")
    return ns
def tap(ns, want):
    for t, (a, b, c, d) in ns:
        if re.search(want, t) and c > a and d > b: sh("shell", "input", "tap", str((a + c) // 2), str((b + d) // 2)); return True
    print("no button:", want); return False
def swipe(): sh("shell", "input", "swipe", "500", "1700", "500", "500", "250"); time.sleep(1.2)

sh("shell", "am", "start", "-W", "-n", "online.forexnerds.app/.MainActivity"); time.sleep(25)
ns = look("home")
if not any("Trade with clarity" in t for t, _ in ns): bad.append("home page didn't show")
for i in range(9): swipe(); look(f"scroll{i}")
sh("shell", "am", "force-stop", "online.forexnerds.app"); sh("shell", "am", "start", "-n", "online.forexnerds.app/.MainActivity"); time.sleep(12)
ns = look("again")
if tap(ns, r"^Log in$"):
    time.sleep(10); ns = look("login")
    if tap(ns, "Continue with Google"): time.sleep(12); look("google")
    sh("shell", "input", "keyevent", "4"); time.sleep(3); look("google-closed")
    sh("shell", "input", "keyevent", "4"); time.sleep(5); look("back")
else: bad.append("no login button")
sh("shell", "cmd", "connectivity", "airplane-mode", "enable"); time.sleep(3)
sh("shell", "am", "force-stop", "online.forexnerds.app"); sh("shell", "am", "start", "-n", "online.forexnerds.app/.MainActivity"); time.sleep(8); look("offline")
sh("shell", "cmd", "connectivity", "airplane-mode", "disable")
crash = sh("logcat", "-d", "-b", "crash"); print(crash[-3000:])
if "online.forexnerds.app" in crash: bad.append("the app crashed")
print("PROBLEMS:", bad); sys.exit(bool(bad))
