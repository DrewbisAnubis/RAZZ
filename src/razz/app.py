from flask import Flask, request, jsonify, render_template
import subprocess
import tempfile
import time
import threading
import os

app = Flask(__name__)
def heartbeat():
    global last_heartbeat
    last_heartbeat = time.time()
    return "", 204
last_heartbeat = time.time()
HEARTBEAT_TIMEOUT = 3000  # seconds
def watchdog():
    global last_heartbeat
    while True:
        time.sleep(2)
        if time.time() - last_heartbeat > HEARTBEAT_TIMEOUT:
            print("Editor closed — shutting down Razz")
            os._exit(0)  # hard exit is OK for local tools

@app.route("/")
def index():
    global last_heartbeat
    last_heartbeat = time.time()
    return render_template("index.html")
@app.route("/heartbeat", methods=["POST"])
def heartbeat():
    global last_heartbeat
    last_heartbeat = time.time()
    return ("", 204)

@app.route("/run", methods=["POST"])
def run_code():
    code = request.json.get("code", "")

    with tempfile.NamedTemporaryFile(suffix=".py", delete=False) as f:
        f.write(code.encode())
        file_path = f.name

    result = subprocess.run(
        ["python", file_path],
        capture_output=True,
        text=True
    )

    return jsonify({
        "stdout": result.stdout,
        "stderr": result.stderr
    })
@app.route("/favicon.ico")
def favicon():
    return ("", 204)
if __name__ == "__main__":
    import os
    port = int(os.environ.get("RAZZ_PORT", "5000"))
    threading.Thread(target=watchdog, daemon=True).start()
    app.run(host="127.0.0.1", port=port, debug=True, use_reloader=False)