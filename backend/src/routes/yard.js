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

// 1. جلب مناطق التخزين (الساحات والمستودعات والصوامع) مع نسب الإشغال الحية
router.get('/zones', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT z.*,
        (SELECT COUNT(*) FROM containers c WHERE c.zone_id = z.id AND c.status = 'IN_YARD') AS current_containers,
        (SELECT COALESCE(SUM(occupied_area_sqm), 0) FROM bulk_cargos b WHERE b.zone_id = z.id AND b.status != 'COMPLETED') AS current_sqm
      FROM storage_zones z
      ORDER BY z.code ASC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب مناطق التخزين', error: err.message });
    }
});

// 2. إضافة ساحة حاويات أو مستودع أو صومعة
router.post('/zones', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER'), async(req, res) => {
    const { code, name_ar, zone_type, total_area_sqm } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await client.query(
            `INSERT INTO storage_zones (code, name_ar, zone_type, total_area_sqm)
       VALUES ($1, $2, $3, $4) RETURNING *`, [code.toUpperCase(), name_ar, zone_type, total_area_sqm || 1000]
        );
        await logAudit(client, req.user.id, 'INSERT', 'storage_zones', result.rows[0].id, null, result.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر إضافة منطقة التخزين (تأكد من عدم تكرار الرمز)', error: err.message });
    } finally {
        client.release();
    }
});

// 3. جلب الحاويات المخزنة في الساحات مع بيانات البوليصة والرحلة
router.get('/containers', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT c.*, m.bl_number, m.consignee_name, m.customs_status,
             v.voyage_number, vs.name AS vessel_name,
             z.code AS zone_code, z.name_ar AS zone_name
      FROM containers c
      LEFT JOIN manifests m ON c.manifest_id = m.id
      LEFT JOIN voyages v ON m.voyage_id = v.id
      LEFT JOIN vessels vs ON v.vessel_id = vs.id
      LEFT JOIN storage_zones z ON c.zone_id = z.id
      ORDER BY c.gated_in_at DESC NULLS LAST
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل الحاويات', error: err.message });
    }
});

// 4. تفريغ وتسكين حاوية جديدة (مع ربط البوليصة ومنع تضارب الإحداثي الشبكي)
router.post('/containers', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER'), async(req, res) => {
    const { container_number, size_type, voyage_id, zone_id, grid_location, weight_tons, bl_number, consignee_name } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        if (grid_location) {
            const slotCheck = await client.query(
                `SELECT container_number FROM containers WHERE zone_id = $1 AND grid_location = $2 AND status = 'IN_YARD'`, [zone_id, grid_location.toUpperCase()]
            );
            if (slotCheck.rows.length > 0) {
                throw new Error(`الموقع الشبكي (${grid_location}) مشغول حالياً بالحاوية ${slotCheck.rows[0].container_number}`);
            }
        }

        let manifestId;
        const mCheck = await client.query(`SELECT id FROM manifests WHERE bl_number = $1`, [bl_number.toUpperCase()]);
        if (mCheck.rows.length > 0) {
            manifestId = mCheck.rows[0].id;
        } else {
            const newManifest = await client.query(
                `INSERT INTO manifests (bl_number, voyage_id, consignee_name, cargo_category)
         VALUES ($1, $2, $3, 'CONTAINER') RETURNING id`, [bl_number.toUpperCase(), voyage_id, consignee_name || 'مستورد عام']
            );
            manifestId = newManifest.rows[0].id;
        }

        const result = await client.query(
            `INSERT INTO containers (manifest_id, container_number, size_type, weight_tons, zone_id, grid_location, status, gated_in_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'IN_YARD', CURRENT_TIMESTAMP) RETURNING *`, [manifestId, container_number.toUpperCase(), size_type, weight_tons, zone_id, grid_location.toUpperCase()]
        );

        await logAudit(client, req.user.id, 'INSERT', 'containers', result.rows[0].id, null, result.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

// 5. جلب البضائع العامة والسائبة
router.get('/bulk', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT b.*, m.bl_number, m.consignee_name, m.customs_status,
             v.voyage_number, vs.name AS vessel_name,
             z.code AS zone_code, z.name_ar AS zone_name
      FROM bulk_cargos b
      LEFT JOIN manifests m ON b.manifest_id = m.id
      LEFT JOIN voyages v ON m.voyage_id = v.id
      LEFT JOIN vessels vs ON v.vessel_id = vs.id
      LEFT JOIN storage_zones z ON b.zone_id = z.id
      ORDER BY b.stored_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل البضائع السائبة', error: err.message });
    }
});

// 6. تسجيل تفريغ وتخزين بضاعة سائبة أو عامة
router.post('/bulk', authenticate, authorizeRoles('SUPER_ADMIN', 'YARD_PLANNER'), async(req, res) => {
    const { bl_number, consignee_name, description_ar, voyage_id, zone_id, initial_weight_tons, occupied_area_sqm } = req.body;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        let manifestId;
        const mCheck = await client.query(`SELECT id FROM manifests WHERE bl_number = $1`, [bl_number.toUpperCase()]);
        if (mCheck.rows.length > 0) {
            manifestId = mCheck.rows[0].id;
        } else {
            const newManifest = await client.query(
                `INSERT INTO manifests (bl_number, voyage_id, consignee_name, cargo_category)
         VALUES ($1, $2, $3, 'BULK_GENERAL') RETURNING id`, [bl_number.toUpperCase(), voyage_id, consignee_name || 'مستورد عام']
            );
            manifestId = newManifest.rows[0].id;
        }

        const result = await client.query(
            `INSERT INTO bulk_cargos (manifest_id, description_ar, zone_id, initial_weight_tons, remaining_weight_tons, occupied_area_sqm)
       VALUES ($1, $2, $3, $4, $4, $5) RETURNING *`, [manifestId, description_ar, zone_id, initial_weight_tons, occupied_area_sqm]
        );

        await client.query(
            `UPDATE storage_zones SET used_area_sqm = used_area_sqm + $1 WHERE id = $2`, [occupied_area_sqm, zone_id]
        );

        await logAudit(client, req.user.id, 'INSERT', 'bulk_cargos', result.rows[0].id, null, result.rows[0], req.ip);
        await client.query('COMMIT');
        res.status(201).json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'تعذر تسجيل البضاعة السائبة', error: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;