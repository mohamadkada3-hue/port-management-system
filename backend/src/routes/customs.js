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

// 1. جلب كافة البوالص الجمركية مع تفاصيل السفينة والحاويات والبضائع التابعة لها
router.get('/manifests', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT m.*,
             v.voyage_number,
             vs.name AS vessel_name,
             u.full_name AS cleared_by_name,
             (SELECT COUNT(*) FROM containers c WHERE c.manifest_id = m.id) AS containers_count,
             (SELECT COALESCE(SUM(b.initial_weight_tons), 0) FROM bulk_cargos b WHERE b.manifest_id = m.id) AS bulk_weight_tons,
             (SELECT string_agg(c.container_number, '، ') FROM containers c WHERE c.manifest_id = m.id) AS container_numbers,
             (SELECT string_agg(b.description_ar, '، ') FROM bulk_cargos b WHERE b.manifest_id = m.id) AS bulk_descriptions
      FROM manifests m
      LEFT JOIN voyages v ON m.voyage_id = v.id
      LEFT JOIN vessels vs ON v.vessel_id = vs.id
      LEFT JOIN users u ON m.customs_cleared_by = u.id
      ORDER BY m.created_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل البوالص الجمركية', error: err.message });
    }
});

// 2. تحديث الحالة الجمركية للبوليصة (قيد المعاينة / إفراج جمركي / حجز)
router.patch('/manifests/:id/status', authenticate, authorizeRoles('SUPER_ADMIN', 'CUSTOMS'), async(req, res) => {
    const { id } = req.params;
    const { customs_status } = req.body;
    const allowed = ['PENDING', 'INSPECTING', 'CLEARED', 'HOLD'];

    if (!allowed.includes(customs_status)) {
        return res.status(400).json({ message: 'حالة جمركية غير صالحة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const prevRes = await client.query(`SELECT * FROM manifests WHERE id = $1`, [id]);
        if (prevRes.rows.length === 0) throw new Error('البوليصة غير موجودة');
        const oldManifest = prevRes.rows[0];

        const isCleared = customs_status === 'CLEARED';
        const updateRes = await client.query(
            `UPDATE manifests
       SET customs_status = $1,
           customs_cleared_by = $2,
           customs_cleared_at = $3
       WHERE id = $4
       RETURNING *`, [
                customs_status,
                isCleared ? req.user.id : null,
                isCleared ? new Date() : null,
                id
            ]
        );

        // إذا تم الإفراج الجمركي، يتم تحويل حاويات البوليصة في الساحة إلى "جاهزة للبوابة"
        if (isCleared) {
            await client.query(
                `UPDATE containers SET status = 'READY_FOR_GATE' WHERE manifest_id = $1 AND status = 'IN_YARD'`, [id]
            );
        } else if (oldManifest.customs_status === 'CLEARED') {
            // في حال التراجع عن الإفراج أو وضع حجز، تعود الحاويات لحالة "في الساحة"
            await client.query(
                `UPDATE containers SET status = 'IN_YARD' WHERE manifest_id = $1 AND status = 'READY_FOR_GATE'`, [id]
            );
        }

        const auditAction = isCleared ? 'APPROVE_CUSTOMS' : 'UPDATE';
        await logAudit(
            client,
            req.user.id,
            auditAction,
            'manifests',
            id, { customs_status: oldManifest.customs_status }, { customs_status },
            req.ip
        );

        await client.query('COMMIT');
        res.json(updateRes.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;