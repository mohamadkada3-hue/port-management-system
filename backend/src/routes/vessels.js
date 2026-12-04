const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const { authenticate, authorizeRoles } = require('../middlewares/auth');

// دالة مساعدة لتسجيل الحركة في سجل التدقيق الحكومي
async function logAudit(client, userId, action, tableName, recordId, oldVal, newVal, ip) {
    await client.query(
        `INSERT INTO audit_logs (user_id, action, table_name, record_id, old_values, new_values, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`, [userId, action, tableName, String(recordId), oldVal ? JSON.stringify(oldVal) : null, newVal ? JSON.stringify(newVal) : null, ip]
    );
}

// 1. جلب جميع الأرصفة
router.get('/berths', authenticate, async(req, res) => {
    try {
        const result = await pool.query('SELECT * FROM berths ORDER BY berth_number ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب بيانات الأرصفة', error: err.message });
    }
});

// 2. إضافة رصيف جديد
router.post('/berths', authenticate, authorizeRoles('SUPER_ADMIN', 'MARINE_OPS'), async(req, res) => {
    const { berth_number, max_length_meters, max_draft_meters } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `INSERT INTO berths (berth_number, max_length_meters, max_draft_meters)
       VALUES ($1, $2, $3) RETURNING *`, [berth_number, max_length_meters, max_draft_meters]
        );
        await logAudit(client, req.user.id, 'INSERT', 'berths', result.rows[0].id, null, result.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر إضافة الرصيف (تأكد من عدم تكرار رقمه)', error: err.message });
    } finally {
        client.release();
    }
});

// 3. جلب جميع السفن
router.get('/vessels', authenticate, async(req, res) => {
    try {
        const result = await pool.query('SELECT * FROM vessels ORDER BY name ASC');
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب بيانات السفن', error: err.message });
    }
});

// 4. إضافة سفينة جديدة
router.post('/vessels', authenticate, authorizeRoles('SUPER_ADMIN', 'MARINE_OPS'), async(req, res) => {
    const { imo_number, name, flag_country, length_meters, draft_meters, gross_tonnage } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `INSERT INTO vessels (imo_number, name, flag_country, length_meters, draft_meters, gross_tonnage)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`, [imo_number, name, flag_country, length_meters, draft_meters, gross_tonnage]
        );
        await logAudit(client, req.user.id, 'INSERT', 'vessels', result.rows[0].id, null, result.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر تسجيل السفينة (تأكد من رقم IMO)', error: err.message });
    } finally {
        client.release();
    }
});

// 5. جلب الرحلات البحرية مع بيانات السفينة والرصيف
router.get('/voyages', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT v.*, vs.name AS vessel_name, vs.imo_number, b.berth_number
      FROM voyages v
      JOIN vessels vs ON v.vessel_id = vs.id
      LEFT JOIN berths b ON v.berth_id = b.id
      ORDER BY v.eta DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب جدول الرحلات', error: err.message });
    }
});

// 6. جدولة رحلة بحرية وتخصيص رصيف (مع التحقق الهندسي للطول والغاطس)
router.post('/voyages', authenticate, authorizeRoles('SUPER_ADMIN', 'MARINE_OPS'), async(req, res) => {
    const { voyage_number, vessel_id, berth_id, eta, pilotage_used, towage_count } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // فحص ملاءمة السفينة للرصيف المختار
        const vesselRes = await client.query('SELECT * FROM vessels WHERE id = $1', [vessel_id]);
        const berthRes = await client.query('SELECT * FROM berths WHERE id = $1', [berth_id]);

        if (vesselRes.rows.length === 0 || berthRes.rows.length === 0) {
            throw new Error('السفينة أو الرصيف غير موجود');
        }

        const vessel = vesselRes.rows[0];
        const berth = berthRes.rows[0];

        if (berth.status !== 'AVAILABLE') {
            throw new Error(`الرصيف ${berth.berth_number} غير متاح حالياً`);
        }
        if (parseFloat(vessel.length_meters) > parseFloat(berth.max_length_meters)) {
            throw new Error(`طول السفينة (${vessel.length_meters}م) يتجاوز الحد الأقصى للرصيف (${berth.max_length_meters}م)`);
        }
        if (parseFloat(vessel.draft_meters) > parseFloat(berth.max_draft_meters)) {
            throw new Error(`غاطس السفينة (${vessel.draft_meters}م) يتجاوز عمق الرصيف (${berth.max_draft_meters}م)`);
        }

        const usePilotage = pilotage_used === false ? false : true;
        const voyageRes = await client.query(
            'INSERT INTO voyages (voyage_number, vessel_id, berth_id, eta, pilotage_used, towage_count) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *', [voyage_number, vessel_id, berth_id, eta, usePilotage, towage_count || 0]
        );
        await logAudit(client, req.user.id, 'INSERT', 'voyages', voyageRes.rows[0].id, null, voyageRes.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(voyageRes.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

// 7. تحديث حالة الرحلة (تأكيد الرسو الفعلي أو المغادرة)
router.patch('/voyages/:id/status', authenticate, authorizeRoles('SUPER_ADMIN', 'MARINE_OPS'), async(req, res) => {
    const { id } = req.params;
    const { status } = req.body; // 'BERTHED' أو 'DEPARTED'
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const oldRes = await client.query('SELECT * FROM voyages WHERE id = $1', [id]);
        if (oldRes.rows.length === 0) throw new Error('الرحلة غير موجودة');
        const oldVoyage = oldRes.rows[0];

        let updatedVoyage;
        if (status === 'BERTHED') {
            const up = await client.query(
                `
                        UPDATE voyages SET status = 'BERTHED', ata = CURRENT_TIMESTAMP WHERE id = $1 RETURNING * `, [id]
            );
            updatedVoyage = up.rows[0];
            await client.query(`
                        UPDATE berths SET status = 'OCCUPIED'
                        WHERE id = $1 `, [oldVoyage.berth_id]);
        } else if (status === 'DEPARTED') {
            const up = await client.query(
                `
                        UPDATE voyages SET status = 'DEPARTED', atd = CURRENT_TIMESTAMP WHERE id = $1 RETURNING * `, [id]
            );
            updatedVoyage = up.rows[0];
            await client.query(`
                        UPDATE berths SET status = 'AVAILABLE'
                        WHERE id = $1 `, [oldVoyage.berth_id]);
        } else {
            throw new Error('حالة رحلة غير صالحة');
        }

        await logAudit(client, req.user.id, 'UPDATE_STATUS', 'voyages', id, oldVoyage, updatedVoyage, req.ip);
        await client.query('COMMIT');
        res.json(updatedVoyage);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;