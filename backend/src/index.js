const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./config/db');
const { authenticate } = require('./middlewares/auth');

const app = express();
app.use(cors());
app.use(express.json());

async function initDatabase() {
    try {
        await pool.query("SELECT 1 FROM roles LIMIT 1");
    } catch (err) {
        if (err.code === "42P01") {
            const sqlPath = require("path").join(__dirname, "../init.sql");
            if (require("fs").existsSync(sqlPath)) {
                console.log("⏳ جاري تهيئة جداول قاعدة البيانات لأول مرة...");
                const sql = require("fs").readFileSync(sqlPath, "utf8");
                await pool.query(sql);
                console.log("✅ تم بناء جميع الجداول والبيانات الأساسية بنجاح!");
            }
        } else {
            console.error("Database check error:", err.message);
        }
    }
}

async function seedDefaultAdmin() {
    try {
        const userCheck = await pool.query("SELECT id FROM users WHERE username = 'admin'");
        if (userCheck.rows.length === 0) {
            const roleRes = await pool.query("SELECT id FROM roles WHERE code = 'SUPER_ADMIN'");
            if (roleRes.rows.length > 0) {
                const hash = await bcrypt.hash('admin123', 10);
                await pool.query(
                    `INSERT INTO users (username, password_hash, full_name, role_id) 
           VALUES ('admin', $1, 'المدير العام للميناء', $2)`, [hash, roleRes.rows[0].id]
                );
                console.log('✅ تم إنشاء حساب المدير الافتراضي: admin / admin123');
            }
        }
    } catch (err) {
        console.error('خطأ أثناء تهيئة المدير الافتراضي:', err.message);
    }
}

app.post('/api/auth/login', async(req, res) => {
    const { username, password } = req.body;
    try {
        const result = await pool.query(
            `SELECT u.id, u.username, u.password_hash, u.full_name, u.is_active, r.code AS role_code, r.name_ar AS role_name
       FROM users u
       JOIN roles r ON u.role_id = r.id
       WHERE u.username = $1`, [username]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        }

        const user = result.rows[0];
        if (!user.is_active) {
            return res.status(403).json({ message: 'هذا الحساب موقوف، راجع إدارة النظام' });
        }

        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ message: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        }

        const token = jwt.sign({ id: user.id, username: user.username, role: user.role_code },
            process.env.JWT_SECRET, { expiresIn: '12h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                username: user.username,
                full_name: user.full_name,
                role_code: user.role_code,
                role_name: user.role_name,
            },
        });
    } catch (err) {
        res.status(500).json({ message: 'خطأ في الخادم الداخلي', error: err.message });
    }
});

app.get('/api/dashboard/stats', authenticate, async(req, res) => {
    try {
        const [vesselsRes, containersRes, bulkRes, usdRes, sypRes, passesRes] = await Promise.all([
            pool.query("SELECT COUNT(*) FROM voyages WHERE status = 'BERTHED'"),
            pool.query("SELECT COUNT(*) FROM containers WHERE status IN ('IN_YARD', 'READY_FOR_GATE')"),
            pool.query("SELECT COALESCE(SUM(remaining_weight_tons), 0) AS total_tons FROM bulk_cargos WHERE status != 'COMPLETED'"),
            pool.query("SELECT COALESCE(SUM(total_amount), 0) AS rev_usd FROM invoices WHERE payment_status = 'PAID' AND COALESCE(currency, 'USD') = 'USD' AND DATE(paid_at) = CURRENT_DATE"),
            pool.query("SELECT COALESCE(SUM(total_amount), 0) AS rev_syp FROM invoices WHERE payment_status = 'PAID' AND currency = 'SYP' AND DATE(paid_at) = CURRENT_DATE"),
            pool.query("SELECT COUNT(*) FROM gate_passes WHERE status IN ('ISSUED', 'ENTERED')")
        ]);

        res.json({
            berthedVessels: parseInt(vesselsRes.rows[0].count),
            containersInYard: parseInt(containersRes.rows[0].count),
            bulkTonsInStorage: parseFloat(bulkRes.rows[0].total_tons),
            dailyRevenueUsd: parseFloat(usdRes.rows[0].rev_usd),
            dailyRevenueSyp: parseFloat(sypRes.rows[0].rev_syp),
            activeGatePasses: parseInt(passesRes.rows[0].count)
        });
    } catch (err) {
        res.status(500).json({ message: 'تعذر جلب إحصائيات لوحة التحكم', error: err.message });
    }
});

const vesselsRoutes = require('./routes/vessels');
app.use('/api/marine', vesselsRoutes);

const yardRoutes = require('./routes/yard');
app.use('/api/yard', yardRoutes);

const userRoutes = require('./routes/users');
app.use('/api/users', userRoutes);

const customsRoutes = require('./routes/customs');
app.use('/api/customs', customsRoutes);

const billingRoutes = require('./routes/billing');
app.use('/api/billing', billingRoutes);

const gatesRoutes = require('./routes/gates');
app.use('/api/gates', gatesRoutes);

const equipmentRoutes = require('./routes/equipment');
app.use('/api/equipment', equipmentRoutes);

const securityRoutes = require('./routes/security');
app.use('/api/security', securityRoutes);

const path = require('path');
const fs = require('fs');
const publicPath = path.join(__dirname, '../public');
if (fs.existsSync(publicPath)) {
    app.use(express.static(publicPath));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(publicPath, 'index.html'));
    });
}

const PORT = process.env.PORT || 4000;
app.listen(PORT, async() => {
    console.log(`🚀 خادم إدارة الميناء يعمل على المنفذ ${PORT}`);
    await initDatabase();
    await seedDefaultAdmin();
});