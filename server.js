const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "12345";
const DATA_FILE = path.join(__dirname, 'pcs.json');

function loadPCs() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, JSON.stringify({}));
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function savePCs(pcs) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(pcs, null, 2));
}

app.get('/api/check', (req, res) => {
    const pcId = req.query.pcId;
    const pcName = req.query.pcName || "DESKTOP-UNKNOWN";
    if (!pcId) return res.json({ allowed: false });

    const pcs = loadPCs();

    if (!pcs[pcId]) {
        pcs[pcId] = {
            pcId: pcId,
            name: pcName,
            enabled: false,
            lastSeen: new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' })
        };
    } else {
        pcs[pcId].lastSeen = new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' });
    }

    savePCs(pcs);
    res.json({ pcId: pcId, name: pcs[pcId].name, allowed: pcs[pcId].enabled });
});

app.get('/api/users', (req, res) => {
    if (req.query.pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    res.json(loadPCs());
});

app.post('/api/toggle', (req, res) => {
    const { pass, pcId, enabled, name } = req.body;
    if (pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    const pcs = loadPCs();
    if (pcs[pcId]) {
        if (typeof enabled === 'boolean') pcs[pcId].enabled = enabled;
        if (typeof name === 'string') pcs[pcId].name = name;
        savePCs(pcs);
    }
    res.json({ success: true, pc: pcs[pcId] });
});

app.post('/api/delete', (req, res) => {
    const { pass, pcId } = req.body;
    if (pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    const pcs = loadPCs();
    delete pcs[pcId];
    savePCs(pcs);
    res.json({ success: true });
});

app.get('/', (req, res) => {
    res.send(`<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Admin Login - Control Panel</title>
    <style>
        body { font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 0; }
        #loginScreen {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
        }
        .login-box {
            background: #1e293b;
            padding: 35px 40px;
            border-radius: 12px;
            box-shadow: 0 8px 25px rgba(0,0,0,0.5);
            text-align: center;
            width: 340px;
            border: 1px solid #334155;
        }
        .login-box h2 { margin-top: 0; color: #38bdf8; font-size: 22px; margin-bottom: 20px; }
        .login-box input {
            width: 100%;
            padding: 12px;
            box-sizing: border-box;
            border-radius: 6px;
            border: 1px solid #475569;
            background: #0f172a;
            color: white;
            font-size: 15px;
            margin-bottom: 15px;
            text-align: center;
        }
        .login-box button {
            width: 100%;
            padding: 12px;
            background: #22c55e;
            border: none;
            border-radius: 6px;
            color: white;
            font-size: 16px;
            font-weight: bold;
            cursor: pointer;
        }
        .login-box button:hover { background: #16a34a; }
        #errorMsg { color: #f87171; font-size: 14px; margin-top: 12px; display: none; font-weight: bold; }

        #dashboardScreen { display: none; padding: 30px; }
        .container { max-width: 900px; margin: 0 auto; background: #1e293b; padding: 25px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.4); }
        .header-bar { margin-top: 0; color: #38bdf8; display: flex; justify-content: space-between; align-items: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #334155; }
        th { background: #0f172a; color: #94a3b8; }
        .btn { padding: 8px 16px; border: none; border-radius: 5px; cursor: pointer; font-weight: bold; color: white; }
        .btn-on { background: #22c55e; }
        .btn-off { background: #ef4444; }
        .btn-del { background: #64748b; margin-left: 8px; }
        input.note-input { padding: 8px; border-radius: 5px; border: 1px solid #475569; background: #0f172a; color: white; width: 160px; font-weight: bold; }
        .badge-on { background: rgba(34, 197, 94, 0.2); color: #4ade80; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
        .badge-off { background: rgba(239, 68, 68, 0.2); color: #f87171; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
        .pc-id { color: #38bdf8; font-family: monospace; font-size: 14px; font-weight: bold; }
    </style>
</head>
<body>

    <div id="loginScreen">
        <div class="login-box">
            <h2>🔒 Admin Access</h2>
            <input type="password" id="passInput" placeholder="Enter Admin Password" onkeydown="if(event.key==='Enter') login()" />
            <button onclick="login()">Login</button>
            <div id="errorMsg">❌ ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।</div>
        </div>
    </div>

    <div id="dashboardScreen">
        <div class="container">
            <h2 class="header-bar">
                <span>💻 PC Name Control Panel (No IP System)</span>
                <button class="btn btn-off" onclick="logout()">Logout</button>
            </h2>
            <table>
                <thead>
                    <tr>
                        <th>Note / Custom Name</th>
                        <th>Auto PC Name</th>
                        <th>Last Active</th>
                        <th>Status</th>
                        <th>Action (ON / OFF)</th>
                    </tr>
                </thead>
                <tbody id="userTable"></tbody>
            </table>
        </div>
    </div>

    <script>
        let currentPass = sessionStorage.getItem('admin_pass') || '';
        if (currentPass) {
            document.getElementById('passInput').value = currentPass;
            login();
        }

        async function login() {
            const pass = document.getElementById('passInput').value;
            const res = await fetch('/api/users?pass=' + encodeURIComponent(pass));
            
            if (!res.ok) {
                document.getElementById('errorMsg').style.display = 'block';
                sessionStorage.removeItem('admin_pass');
                return;
            }

            currentPass = pass;
            sessionStorage.setItem('admin_pass', pass);
            document.getElementById('errorMsg').style.display = 'none';
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('dashboardScreen').style.display = 'block';

            const pcs = await res.json();
            renderTable(pcs);
        }

        function logout() {
            currentPass = '';
            sessionStorage.removeItem('admin_pass');
            document.getElementById('passInput').value = '';
            document.getElementById('dashboardScreen').style.display = 'none';
            document.getElementById('loginScreen').style.display = 'flex';
        }

        async function loadData() {
            if (!currentPass) return;
            const res = await fetch('/api/users?pass=' + encodeURIComponent(currentPass));
            if (!res.ok) {
                logout();
                return;
            }
            const pcs = await res.json();
            renderTable(pcs);
        }

        function renderTable(pcs) {
            const tbody = document.getElementById('userTable');
            tbody.innerHTML = '';
            const keys = Object.keys(pcs);
            if (keys.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No PC connected yet.</td></tr>';
                return;
            }
            keys.forEach(pcId => {
                const u = pcs[pcId];
                const tr = document.createElement('tr');

                const tdName = document.createElement('td');
                const inp = document.createElement('input');
                inp.className = 'note-input';
                inp.type = 'text';
                inp.value = u.name;
                inp.onchange = function() { updateName(pcId, inp.value); };
                tdName.appendChild(inp);

                const tdId = document.createElement('td');
                tdId.className = 'pc-id';
                tdId.textContent = u.pcId;

                const tdSeen = document.createElement('td');
                tdSeen.style.cssText = 'font-size:13px; color:#94a3b8;';
                tdSeen.textContent = u.lastSeen;

                const tdStatus = document.createElement('td');
                const span = document.createElement('span');
                span.className = u.enabled ? 'badge-on' : 'badge-off';
                span.textContent = u.enabled ? 'ACTIVE (ON)' : 'BLOCKED (OFF)';
                tdStatus.appendChild(span);

                const tdAction = document.createElement('td');
                const btnToggle = document.createElement('button');
                btnToggle.className = 'btn ' + (u.enabled ? 'btn-off' : 'btn-on');
                btnToggle.textContent = 'Turn ' + (u.enabled ? 'OFF' : 'ON');
                btnToggle.onclick = function() { togglePC(pcId, !u.enabled); };

                const btnDel = document.createElement('button');
                btnDel.className = 'btn btn-del';
                btnDel.textContent = 'Delete';
                btnDel.onclick = function() { deletePC(pcId); };

                tdAction.appendChild(btnToggle);
                tdAction.appendChild(btnDel);

                tr.appendChild(tdName);
                tr.appendChild(tdId);
                tr.appendChild(tdSeen);
                tr.appendChild(tdStatus);
                tr.appendChild(tdAction);
                tbody.appendChild(tr);
            });
        }

        async function togglePC(pcId, newState) {
            await fetch('/api/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: currentPass, pcId, enabled: newState }) });
            loadData();
        }
        async function updateName(pcId, newName) {
            await fetch('/api/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: currentPass, pcId, name: newName }) });
        }
        async function deletePC(pcId) {
            await fetch('/api/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: currentPass, pcId }) });
            loadData();
        }

        setInterval(() => {
            if (currentPass) loadData();
        }, 5000);
    </script>
</body>
</html>`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on port ' + PORT));
