const express = require('express');
const cors = require('cors');
const fs = require('fs');
const net = require('net');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// পাসওয়ার্ড Railway-এর Variables থেকে আসবে, কোডে কোনো ডিফল্ট পাসওয়ার্ড নেই
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
    console.error('ADMIN_PASSWORD সেট করা নেই। Railway > Variables এ যোগ করুন।');
    process.exit(1);
}

// Railway Volume থাকলে ডাটা সেখানে থাকবে, ফলে redeploy করলেও মুছবে না
const DATA_DIR = process.env.RAILWAY_VOLUME_MOUNT_PATH || __dirname;
const DATA_FILE = path.join(DATA_DIR, 'users.json');

// ডাটা লোড ও সেভ করার ফাংশন
function loadUsers() {
    if (!fs.existsSync(DATA_FILE)) {
        fs.writeFileSync(DATA_FILE, JSON.stringify({}));
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function saveUsers(users) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(users, null, 2));
}

// ক্লায়েন্টের আসল IP: Railway নিজে X-Real-IP সেট করে
function getClientIp(req) {
    const real = String(req.headers['x-real-ip'] || '').trim();
    const ip = net.isIP(real) ? real : req.socket.remoteAddress;
    return ip.replace(/^::ffff:/, '');
}

// ১. এক্সটেনশন থেকে পারমিশন চেক করার API
app.get('/api/check', (req, res) => {
    const ip = getClientIp(req);
    const users = loadUsers();

    // নতুন IP হলে অটোমেটিক লিস্টে যুক্ত হবে এবং ডিফল্টভাবে OFF (false) থাকবে
    if (!users[ip]) {
        users[ip] = { ip: ip, name: "New User", enabled: false };
    }
    users[ip].lastSeen = new Date().toLocaleString('en-US', { timeZone: 'Asia/Dhaka' });

    saveUsers(users);
    res.json({ ip: ip, allowed: users[ip].enabled });
});

// ২. অ্যাডমিন প্যানেলের জন্য সব ইউজারের লিস্ট API
app.get('/api/users', (req, res) => {
    if (req.query.pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    res.json(loadUsers());
});

// ৩. ON/OFF এবং নাম পরিবর্তন করার API
app.post('/api/toggle', (req, res) => {
    const { pass, ip, enabled, name } = req.body || {};
    if (pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    const users = loadUsers();
    if (users[ip]) {
        if (typeof enabled === 'boolean') users[ip].enabled = enabled;
        if (typeof name === 'string') users[ip].name = name.slice(0, 60);
        saveUsers(users);
    }
    res.json({ success: true, user: users[ip] });
});

// ৪. কোনো IP ডিলিট করার API
app.post('/api/delete', (req, res) => {
    const { pass, ip } = req.body || {};
    if (pass !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: "Wrong Password" });
    }
    const users = loadUsers();
    delete users[ip];
    saveUsers(users);
    res.json({ success: true });
});

// ৫. আপনার কন্ট্রোল প্যানেল ওয়েবপেজ (HTML)
app.get('/', (req, res) => {
    res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Extension Control Panel</title>
    <style>
        body { font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; padding: 30px; }
        .container { max-width: 900px; margin: 0 auto; background: #1e293b; padding: 25px; border-radius: 10px; box-shadow: 0 4px 15px rgba(0,0,0,0.4); overflow-x: auto; }
        h2 { margin-top: 0; color: #38bdf8; display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #334155; }
        th { background: #0f172a; color: #94a3b8; }
        .btn { padding: 8px 16px; border: none; border-radius: 5px; cursor: pointer; font-weight: bold; color: white; }
        .btn-on { background: #22c55e; }
        .btn-off { background: #ef4444; }
        .btn-del { background: #64748b; margin-left: 8px; }
        input[type="text"], input[type="password"] { padding: 8px; border-radius: 5px; border: 1px solid #475569; background: #0f172a; color: white; }
        .status-badge { padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; }
        .badge-on { background: rgba(34, 197, 94, 0.2); color: #4ade80; }
        .badge-off { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    </style>
</head>
<body>
    <div class="container">
        <h2>
            <span>⚡ Extension IP Control Panel</span>
            <div>
                <input type="password" id="passInput" placeholder="Enter Admin Password" />
                <button class="btn btn-on" onclick="loadData()">Login / Refresh</button>
            </div>
        </h2>
        <table>
            <thead>
                <tr>
                    <th>User Name (Note)</th>
                    <th>PC IP Address</th>
                    <th>Last Active</th>
                    <th>Status</th>
                    <th>Action (ON / OFF)</th>
                </tr>
            </thead>
            <tbody id="userTable">
                <tr><td colspan="5" style="text-align:center;">পাসওয়ার্ড দিয়ে Login বাটনে ক্লিক করুন</td></tr>
            </tbody>
        </table>
    </div>

    <script>
        // নামের ভেতরের বিশেষ অক্ষর যেন কোড হিসেবে না চলে
        function esc(s) {
            return String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
        }

        let savedPass = localStorage.getItem('admin_pass') || '';
        if (savedPass) {
            document.getElementById('passInput').value = savedPass;
            loadData();
        }

        async function loadData() {
            const pass = document.getElementById('passInput').value;
            const res = await fetch('/api/users?pass=' + encodeURIComponent(pass));
            if (!res.ok) {
                localStorage.removeItem('admin_pass');
                document.getElementById('passInput').value = '';
                alert('ভুল পাসওয়ার্ড!');
                return;
            }
            localStorage.setItem('admin_pass', pass);
            const users = await res.json();
            const tbody = document.getElementById('userTable');
            tbody.innerHTML = '';

            const keys = Object.keys(users);
            if (keys.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">এখনো কোনো পিসি থেকে এক্সটেনশন রান করা হয়নি।</td></tr>';
                return;
            }

            keys.forEach(ip => {
                const u = users[ip];
                const tr = document.createElement('tr');
                tr.innerHTML = \`
                    <td>
                        <input type="text" value="\${esc(u.name)}" onchange="updateName('\${esc(ip)}', this.value)" style="width:130px;" />
                    </td>
                    <td><b>\${esc(u.ip)}</b></td>
                    <td style="font-size:13px; color:#94a3b8;">\${esc(u.lastSeen)}</td>
                    <td>
                        <span class="status-badge \${u.enabled ? 'badge-on' : 'badge-off'}">
                            \${u.enabled ? 'ACTIVE (ON)' : 'BLOCKED (OFF)'}
                        </span>
                    </td>
                    <td>
                        <button class="btn \${u.enabled ? 'btn-off' : 'btn-on'}" onclick="toggleUser('\${esc(ip)}', \${!u.enabled})">
                            Turn \${u.enabled ? 'OFF' : 'ON'}
                        </button>
                        <button class="btn btn-del" onclick="deleteUser('\${esc(ip)}')">Delete</button>
                    </td>
                \`;
                tbody.appendChild(tr);
            });
        }

        async function toggleUser(ip, newState) {
            const pass = document.getElementById('passInput').value;
            await fetch('/api/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pass, ip, enabled: newState })
            });
            loadData();
        }

        async function updateName(ip, newName) {
            const pass = document.getElementById('passInput').value;
            await fetch('/api/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pass, ip, name: newName })
            });
        }

        async function deleteUser(ip) {
            if (!confirm('আপনি কি এই IP মুছে ফেলতে চান?')) return;
            const pass = document.getElementById('passInput').value;
            await fetch('/api/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ pass, ip })
            });
            loadData();
        }

        // প্রতি ৫ সেকেন্ডে অটো রিফ্রেশ, তবে টাইপ করার সময় নয়
        setInterval(() => {
            const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
            if (!typing && localStorage.getItem('admin_pass')) loadData();
        }, 5000);
    </script>
</body>
</html>
    `);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Server running on port ' + PORT));
