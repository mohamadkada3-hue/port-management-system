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

// 1. جلب قوالب التصاريح النشطة
router.get('/templates', authenticate, async(req, res) => {
    try {
        const result = await pool.query(
            `SELECT * FROM pass_templates WHERE is_active = TRUE ORDER BY id ASC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب قوالب التصاريح', error: err.message });
    }
});

// 2. جلب البوالص المتاحة للربط بالتصاريح
router.get('/manifests', authenticate, async(req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, bl_number, consignee_name, customs_status
       FROM manifests
       ORDER BY created_at DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب البوالص', error: err.message });
    }
});

// 3. جلب سجل تصاريح البوابات مع بيانات القبان
router.get('/passes', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT gp.*,
             pt.title_ar AS template_title,
             m.bl_number,
             m.consignee_name,
             wt.tare_weight_tons,
             wt.gross_weight_tons,
             wt.net_weight_tons
      FROM gate_passes gp
      LEFT JOIN pass_templates pt ON gp.template_id = pt.id
      LEFT JOIN manifests m ON gp.manifest_id = m.id
      LEFT JOIN LATERAL (
        SELECT tare_weight_tons, gross_weight_tons, net_weight_tons
        FROM weighbridge_tickets
        WHERE gate_pass_id = gp.id
        ORDER BY id DESC
        LIMIT 1
      ) wt ON TRUE
      ORDER BY gp.created_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب تصاريح البوابات', error: err.message });
    }
});

// 4. إصدار تصريح بوابة جديد مع التحقق من القيود الجمركية والمالية
router.post('/passes', authenticate, authorizeRoles('SUPER_ADMIN', 'GATE_SECURITY'), async(req, res) => {
    const { template_id, manifest_id, driver_name, truck_plate, notes } = req.body;
    if (!template_id || !driver_name || !truck_plate) {
        return res.status(400).json({ message: 'يرجى تحديد نوع التصريح واسم السائق ورقم اللوحة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const tplRes = await client.query(`SELECT * FROM pass_templates WHERE id = $1`, [template_id]);
        if (tplRes.rows.length === 0) throw new Error('قالب التصريح غير موجود');
        const tpl = tplRes.rows[0];

        const cleanManifestId = manifest_id && String(manifest_id).trim() !== '' ? manifest_id : null;

        if ((tpl.requires_customs_clearance || tpl.requires_payment) && !cleanManifestId) {
            throw new Error('هذا النوع من التصاريح يتطلب اختيار بوليصة شحن مرتبطة');
        }

        if (cleanManifestId) {
            const manRes = await client.query(`SELECT * FROM manifests WHERE id = $1`, [cleanManifestId]);
            if (manRes.rows.length === 0) throw new Error('البوليصة المحددة غير موجودة');
            const manifest = manRes.rows[0];

            if (tpl.requires_customs_clearance && manifest.customs_status !== 'CLEARED') {
                throw new Error(`ممنوع الإصدار: البوليصة (${manifest.bl_number}) لم تحصل على الإفراج الجمركي بعد`);
            }

            if (tpl.requires_payment) {
                const invRes = await client.query(
                    `SELECT COUNT(*) FROM invoices WHERE manifest_id = $1 AND payment_status = 'PAID'`, [cleanManifestId]
                );
                if (parseInt(invRes.rows[0].count, 10) === 0) {
                    throw new Error(`ممنوع الإصدار: لا توجد فاتورة مسددة للبوليصة (${manifest.bl_number})`);
                }
            }
        }

        const passNumber = `GP-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
        const insertRes = await client.query(
            `INSERT INTO gate_passes (pass_number, template_id, manifest_id, driver_name, truck_plate, status, notes, issued_by)
       VALUES ($1, $2, $3, $4, $5, 'ISSUED', $6, $7)
       RETURNING *`, [passNumber, template_id, cleanManifestId, driver_name.trim(), truck_plate.trim(), notes || null, req.user.id]
        );

        const createdPass = insertRes.rows[0];
        await logAudit(client, req.user.id, 'INSERT', 'gate_passes', createdPass.id, null, createdPass, req.ip);
        await client.query('COMMIT');
        res.status(201).json(createdPass);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

// 5. تحديث حالة حركة التصريح (دخول / خروج)
router.patch('/passes/:id/status', authenticate, authorizeRoles('SUPER_ADMIN', 'GATE_SECURITY'), async(req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    if (!['ENTERED', 'COMPLETED'].includes(status)) {
        return res.status(400).json({ message: 'حالة حركة غير صالحة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const prevRes = await client.query(`SELECT * FROM gate_passes WHERE id = $1`, [id]);
        if (prevRes.rows.length === 0) throw new Error('التصريح غير موجود');

        const timeField = status === 'ENTERED' ? 'entered_at = NOW()' : 'exited_at = NOW()';
        const updRes = await client.query(
            `UPDATE gate_passes SET status = $1, ${timeField} WHERE id = $2 RETURNING *`, [status, id]
        );

        await logAudit(client, req.user.id, 'UPDATE', 'gate_passes', id, { status: prevRes.rows[0].status }, { status }, req.ip);
        await client.query('COMMIT');
        res.json(updRes.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

// 6. تسجيل تذكرة ميزان القبان
router.post('/weighbridge', authenticate, authorizeRoles('SUPER_ADMIN', 'GATE_SECURITY'), async(req, res) => {
    const { gate_pass_id, tare_weight_tons, gross_weight_tons } = req.body;
    const tare = parseFloat(tare_weight_tons);
    const gross = parseFloat(gross_weight_tons);

    if (!gate_pass_id || isNaN(tare) || isNaN(gross) || gross < tare) {
        return res.status(400).json({ message: 'يرجى إدخال أوزان صحيحة (الوزن القائم يجب أن يكون أكبر من أو يساوي الفارغ)' });
    }

    const net = Number((gross - tare).toFixed(3));
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const resWt = await client.query(
            `INSERT INTO weighbridge_tickets (gate_pass_id, tare_weight_tons, gross_weight_tons, net_weight_tons, operator_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`, [gate_pass_id, tare, gross, net, req.user.id]
        );
        const ticket = resWt.rows[0];
        await logAudit(client, req.user.id, 'INSERT', 'weighbridge_tickets', ticket.id, null, ticket, req.ip);
        await client.query('COMMIT');
        res.status(201).json(ticket);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر تسجيل تذكرة القبان', error: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;