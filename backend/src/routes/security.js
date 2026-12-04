const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorizeRoles } = require('../middlewares/auth');

async function logAudit(client, userId, action, tableName, recordId, oldVal, newVal, ip) {
    await client.query(
        `INSERT INTO audit_logs (user_id, action, table_name, record_id, old_values, new_values, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`, [userId, action, tableName, String(recordId), oldVal ? JSON.stringify(oldVal) : null, newVal ? JSON.stringify(newVal) : null, ip]
    );
}

// 1. جلب كافة قوالب التصاريح (النشطة والموقوفة)
router.get('/templates', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM pass_templates ORDER BY id ASC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب قوالب التصاريح', error: err.message });
    }
});

// 2. إنشاء قالب تصريح ديناميكي جديد
router.post('/templates', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    const { code, title_ar, requires_customs_clearance, requires_payment } = req.body;
    if (!code || !title_ar) {
        return res.status(400).json({ message: 'يرجى إدخال رمز القالب وعنوانه بالعربية' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `INSERT INTO pass_templates (code, title_ar, requires_customs_clearance, requires_payment, is_active)
       VALUES ($1, $2, $3, $4, TRUE) RETURNING *`, [
                code.toUpperCase().trim(),
                title_ar.trim(),
                Boolean(requires_customs_clearance),
                Boolean(requires_payment)
            ]
        );
        const tpl = result.rows[0];
        await logAudit(client, req.user.id, 'INSERT', 'pass_templates', tpl.id, null, tpl, req.ip);
        await client.query('COMMIT');
        res.status(201).json(tpl);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر إنشاء قالب التصريح (تأكد من عدم تكرار الرمز)', error: err.message });
    } finally {
        client.release();
    }
});

// 3. تفعيل أو إيقاف قالب تصريح
router.patch('/templates/:id/toggle', authenticate, authorizeRoles('SUPER_ADMIN'), async(req, res) => {
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const prev = await client.query(`SELECT * FROM pass_templates WHERE id = $1`, [id]);
        if (prev.rows.length === 0) throw new Error('قالب التصريح غير موجود');

        const newActive = !prev.rows[0].is_active;
        const updated = await client.query(
            `UPDATE pass_templates SET is_active = $1 WHERE id = $2 RETURNING *`, [newActive, id]
        );

        await logAudit(client, req.user.id, 'UPDATE', 'pass_templates', id, { is_active: prev.rows[0].is_active }, { is_active: newActive }, req.ip);
        await client.query('COMMIT');
        res.json(updated.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

// 4. جلب سجل التدقيق الأمني (Audit Logs)
router.get('/audit-logs', authenticate, authorizeRoles('SUPER_ADMIN', 'GATE_SECURITY'), async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT al.*,
             u.full_name AS user_full_name,
             u.username AS user_username
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT 100
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل التدقيق الأمني', error: err.message });
    }
});

module.exports = router;