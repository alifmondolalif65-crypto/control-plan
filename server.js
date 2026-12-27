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
    <title>PC Name Control Panel</title>
    <style>
        body { font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; padding: 30px; }
        .container { max-width: 900px; margin: 0 auto; background: #1e293b; padding: 25px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.4); }
        h2 { margin-top: 0; color: #38bdf8; display: flex; justify-content: space-between; align-items: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #334155; }
        th { background: #0f172a; color: #94a3b8; }
        .btn { padding: 8px 16px; border: none; border-radius: 5px; cursor: pointer; font-weight: bold; color: white; }
        .btn-on { background: #22c55e; }
        .btn-off { background: #ef4444; }
        .btn-del { background: #64748b; margin-left: 8px; }
        input { padding: 8px; border-radius: 5px; border: 1px solid #475569; background: #0f172a; color: white; }
        .badge-on { background: rgba(34, 197, 94, 0.2); color: #4ade80; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
        .badge-off { background: rgba(239, 68, 68, 0.2); color: #f87171; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
        .pc-id { color: #38bdf8; font-family: monospace; font-size: 14px; font-weight: bold; }
    </style>
</head>
<body>
    <div class="container">
        <h2>
            <span>💻 PC Name Control Panel (No IP System)</span>
            <div>
                <input type="password" id="passInput" placeholder="Enter Admin Password" />
                <button class="btn btn-on" onclick="loadData()">Login / Refresh</button>
            </div>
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
            <tbody id="userTable">
                <tr><td colspan="5" style="text-align:center;">Enter Password and click Login</td></tr>
            </tbody>
        </table>
    </div>
    <script>
        let savedPass = localStorage.getItem('admin_pass') || '';
        if (savedPass) {
            document.getElementById('passInput').value = savedPass;
            loadData();
        }

        async function loadData() {
            const pass = document.getElementById('passInput').value;
            localStorage.setItem('admin_pass', pass);
            const res = await fetch('/api/users?pass=' + encodeURIComponent(pass));
            if (!res.ok) return;
            const pcs = await res.json();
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
                tr.innerHTML = '<td><input type="text" value="' + u.name + '" onchange="updateName(\'' + pcId + '\', this.value)" style="width:160px; font-weight:bold;" /></td>' +
                    '<td class="pc-id">' + u.pcId + '</td>' +
                    '<td style="font-size:13px; color:#94a3b8;">' + u.lastSeen + '</td>' +
                    '<td><span class="' + (u.enabled ? 'badge-on' : 'badge-off') + '">' + (u.enabled ? 'ACTIVE (ON)' : 'BLOCKED (OFF)') + '</span></td>' +
                    '<td><button class="btn ' + (u.enabled ? 'btn-off' : 'btn-on') + '" onclick="togglePC(\'' + pcId + '\', ' + (!u.enabled) + ')">Turn ' + (u.enabled ? 'OFF' : 'ON') + '</button>' +
                    '<button class="btn btn-del" onclick="deletePC(\'' + pcId + '\')">Delete</button></td>';
                tbody.appendChild(tr);
            });
        }
        async function togglePC(pcId, newState) {
            const pass = document.getElementById('passInput').value;
            await fetch('/api/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass, pcId, enabled: newState }) });
            loadData();
        }
        async function updateName(pcId, newName) {
            const pass = document.getElementById('passInput').value;
            await fetch('/api/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass, pcId, name: newName }) });
        }
        async function deletePC(pcId) {
            const pass = document.getElementById('passInput').value;
            await fetch('/api/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass, pcId }) });
            loadData();
        }
        setInterval(loadData, 5000);
    </script>
</body>
</html>`);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on port ' + PORT));
