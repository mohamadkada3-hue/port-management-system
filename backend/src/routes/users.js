const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { authenticate, authorizeRoles } = require('../middlewares/auth');

async function logAudit(client, userId, action, tableName, recordId, oldVal, newVal, ip) {
    await client.query(
        `INSERT INTO audit_logs (user_id, action, table_name, record_id, old_values, new_values, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`, [userId, action, tableName, String(recordId), oldVal ? JSON.stringify(oldVal) : null, newVal ? JSON.stringify(newVal) : null, ip]
    );
}

router.get('/roles', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    try {
        const result = await pool.query(`SELECT id, code, name_ar FROM roles ORDER BY id ASC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب الأدوار الوظيفية', error: err.message });
    }
});

router.get('/', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT u.id, u.username, u.full_name, u.is_active, u.created_at,
             r.id AS role_id, r.code AS role_code, r.name_ar AS role_name_ar
      FROM users u
      LEFT JOIN roles r ON u.role_id = r.id
      ORDER BY u.created_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل الموظفين', error: err.message });
    }
});

router.post('/', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    const { username, password, full_name, role_id } = req.body;
    if (!username || !password || !full_name || !role_id) {
        return res.status(400).json({ message: 'يرجى تعبئة جميع الحقول المطلوبة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const hashed = await bcrypt.hash(password.trim(), 10);

        const result = await client.query(
            `INSERT INTO users (username, password_hash, full_name, role_id, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, username, full_name, role_id, is_active, created_at`, [username.trim().toLowerCase(), hashed, full_name.trim(), role_id]
        );

        await logAudit(client, req.user.id, 'INSERT', 'users', result.rows[0].id, null, { username: result.rows[0].username, role_id }, req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر إنشاء الحساب (تأكد من عدم تكرار اسم المستخدم)', error: err.message });
    } finally {
        client.release();
    }
});

router.patch('/:id/toggle-status', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    const { id } = req.params;
    if (String(id) === String(req.user.id)) {
        return res.status(400).json({ message: 'لا يمكنك تعطيل حسابك الشخصي أثناء تسجيل الدخول' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `UPDATE users SET is_active = NOT is_active WHERE id = $1 RETURNING id, username, is_active`, [id]
        );
        if (result.rows.length === 0) throw new Error('المستخدم غير موجود');

        await logAudit(client, req.user.id, 'UPDATE', 'users', id, null, { is_active: result.rows[0].is_active }, req.ip);
        await client.query('COMMIT');
        res.json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});


router.put("/me/profile", authenticate, async (req, res) => {
    const { currentPassword, newUsername, newPassword } = req.body;
    if (!currentPassword) {
        return res.status(400).json({ message: "يرجى إدخال كلمة المرور الحالية للتأكيد" });
    }
    if (!newUsername && !newPassword) {
        return res.status(400).json({ message: "يرجى إدخال اسم مستخدم جديد أو كلمة مرور جديدة" });
    }
    if (newPassword && newPassword.length < 6) {
        return res.status(400).json({ message: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const userRes = await client.query(
            `SELECT u.id, u.username, u.password_hash, u.full_name, r.code AS role_code, r.name_ar AS role_name
             FROM users u LEFT JOIN roles r ON u.role_id = r.id WHERE u.id = $1`,
            [req.user.id]
        );
        if (userRes.rows.length === 0) throw new Error("المستخدم غير موجود");
        const currentUser = userRes.rows[0];

        const validPass = await bcrypt.compare(currentPassword, currentUser.password_hash);
        if (!validPass) {
            await client.query("ROLLBACK");
            return res.status(401).json({ message: "كلمة المرور الحالية غير صحيحة" });
        }

        const finalUsername = newUsername ? newUsername.trim() : currentUser.username;
        if (finalUsername !== currentUser.username) {
            const dupCheck = await client.query("SELECT id FROM users WHERE username = $1 AND id != $2", [finalUsername, req.user.id]);
            if (dupCheck.rows.length > 0) {
                await client.query("ROLLBACK");
                return res.status(409).json({ message: "اسم المستخدم الجديد مستخدم بالفعل من قبل موظف آخر" });
            }
        }

        const finalHash = newPassword ? await bcrypt.hash(newPassword, 10) : currentUser.password_hash;
        await client.query(
            "UPDATE users SET username = $1, password_hash = $2 WHERE id = $3",
            [finalUsername, finalHash, req.user.id]
        );

        const roleCode = currentUser.role_code || req.user.role || (currentUser.username === "admin" ? "SUPER_ADMIN" : "");
        const jwt = require("jsonwebtoken");
        const newToken = jwt.sign(
            { id: currentUser.id, username: finalUsername, role: roleCode },
            process.env.JWT_SECRET,
            { expiresIn: "12h" }
        );

        await logAudit(
            client,
            req.user.id,
            "UPDATE_PROFILE",
            "users",
            req.user.id,
            { username: currentUser.username },
            { username: finalUsername, password_changed: Boolean(newPassword) },
            req.ip
        );
        await client.query("COMMIT");

        res.json({
            message: "تم تحديث بيانات الحساب بنجاح",
            token: newToken,
            user: {
                id: currentUser.id,
                username: finalUsername,
                full_name: currentUser.full_name,
                role: roleCode,
                role_code: roleCode,
                role_name: currentUser.role_name
            }
        });
    } catch (err) {
        await client.query("ROLLBACK");
        res.status(500).json({ message: err.message || "حدث خطأ أثناء تحديث الحساب" });
    } finally {
        client.release();
    }
});

module.exports = router;