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

router.get('/', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM equipment ORDER BY id ASC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب قائمة المعدات', error: err.message });
    }
});

router.post('/', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER', 'MARINE_OPS'), async(req, res) => {
    const { code, name_ar, equipment_type, hourly_rate, currency, maintenance_interval_hours } = req.body;
    if (!code || !name_ar || !equipment_type || !hourly_rate) {
        return res.status(400).json({ message: 'يرجى استكمال بيانات المعدة الأساسية' });
    }

    const curr = currency === 'SYP' ? 'SYP' : 'USD';
    try {
        const interval = maintenance_interval_hours !== undefined && maintenance_interval_hours !== '' ? maintenance_interval_hours : 500;
        const result = await pool.query(
            `INSERT INTO equipment (code, name_ar, equipment_type, hourly_rate, currency, maintenance_interval_hours)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [code.toUpperCase().trim(), name_ar.trim(), equipment_type, hourly_rate, curr, interval]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(400).json({ message: 'تعذر إضافة المعدة (تأكد من عدم تكرار الرمز)', error: err.message });
    }
});

router.patch('/:id/status', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER', 'MARINE_OPS'), async(req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    if (!['ACTIVE', 'IN_USE', 'MAINTENANCE'].includes(status)) {
        return res.status(400).json({ message: 'حالة معدة غير صالحة' });
    }

    try {
        const result = await pool.query(
            `UPDATE equipment SET status = $1 WHERE id = $2 RETURNING *`, [status, id]
        );
        if (result.rows.length === 0) return res.status(404).json({ message: 'المعدة غير موجودة' });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

router.get('/logs', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT el.*,
             e.code AS equipment_code,
             e.name_ar AS equipment_name,
             e.hourly_rate,
             e.currency,
             (el.hours_worked * e.hourly_rate) AS total_cost,
             m.bl_number,
             m.consignee_name,
             u.full_name AS logged_by_name
      FROM equipment_logs el
      JOIN equipment e ON el.equipment_id = e.id
      JOIN manifests m ON el.manifest_id = m.id
      LEFT JOIN users u ON el.logged_by = u.id
      ORDER BY el.logged_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل التشغيل', error: err.message });
    }
});

router.post('/logs', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER', 'MARINE_OPS'), async(req, res) => {
    const { equipment_id, manifest_id, hours_worked } = req.body;
    const hours = parseFloat(hours_worked);

    if (!equipment_id || !manifest_id || isNaN(hours) || hours <= 0) {
        return res.status(400).json({ message: 'يرجى اختيار المعدة والبوليصة وإدخال ساعات عمل صحيحة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const eqRes = await client.query(`SELECT * FROM equipment WHERE id = $1 FOR UPDATE`, [equipment_id]);
        if (eqRes.rows.length === 0) throw new Error('المعدة غير موجودة');
        const eq = eqRes.rows[0];

        if (eq.status === 'MAINTENANCE') {
            throw new Error(`المعدة (${eq.name_ar}) متوقفة حالياً للصيانة الدورية ولا يمكن تشغيلها`);
        }

        const logRes = await client.query(
            `INSERT INTO equipment_logs (equipment_id, manifest_id, hours_worked, logged_by)
       VALUES ($1, $2, $3, $4) RETURNING *`, [equipment_id, manifest_id, hours, req.user.id]
        );

        const newTotalHours = Number((parseFloat(eq.total_operating_hours) + hours).toFixed(2));
        await client.query(
            `UPDATE equipment SET total_operating_hours = $1 WHERE id = $2`, [newTotalHours, equipment_id]
        );

        await logAudit(client, req.user.id, 'INSERT', 'equipment_logs', logRes.rows[0].id, null, { equipment_id, manifest_id, hours_worked: hours }, req.ip);

        await client.query('COMMIT');
        res.status(201).json(logRes.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;