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

// 1. جلب بنود التعرفة المعتمدة
router.get('/tariffs', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM tariff_rates ORDER BY id ASC`);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب جدول التعرفة', error: err.message });
    }
});

// 2. إضافة بند تعرفة جديد مع العملة
router.post('/tariffs', authenticate, authorizeRoles('SUPER_ADMIN', 'ACCOUNTANT'), async(req, res) => {
    const { service_code, description_ar, unit_type, rate_amount, currency, free_grace_days, overdue_multiplier } = req.body;
    const curr = currency === 'SYP' ? 'SYP' : 'USD';
    try {
        const result = await pool.query(
            `INSERT INTO tariff_rates (service_code, description_ar, unit_type, rate_amount, currency, free_grace_days, overdue_multiplier)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [
                service_code.toUpperCase().trim(),
                description_ar,
                unit_type || 'UNIT',
                rate_amount,
                curr,
                free_grace_days !== undefined ? free_grace_days : 5,
                overdue_multiplier !== undefined ? overdue_multiplier : 1.5
            ]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(400).json({ message: 'تعذر إضافة بند التعرفة (تأكد من عدم تكرار الرمز)', error: err.message });
    }
});

// 3. جلب البوالص المتاحة لإصدار فواتير لها
router.get('/billable-manifests', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT m.id, m.bl_number, m.consignee_name, m.cargo_category, m.customs_status, m.created_at,
             GREATEST(1, CEIL(EXTRACT(EPOCH FROM (NOW() - m.created_at)) / 86400))::INT AS storage_days,
             (SELECT COUNT(*)::INT FROM containers c WHERE c.manifest_id = m.id) AS containers_count,
             (SELECT COALESCE(SUM(b.initial_weight_tons), 0) FROM bulk_cargos b WHERE b.manifest_id = m.id) AS bulk_weight_tons,
             (SELECT COALESCE(SUM(b.occupied_area_sqm), 0) FROM bulk_cargos b WHERE b.manifest_id = m.id) AS bulk_area_sqm
      FROM manifests m
      ORDER BY m.created_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب البوالص', error: err.message });
    }
});

// 4. جلب كافة الفواتير مع بنودها
router.get('/invoices', authenticate, async(req, res) => {
    try {
        const result = await pool.query(`
      SELECT i.*,
             m.bl_number,
             m.consignee_name,
             u.full_name AS issued_by_name,
             COALESCE(
               (SELECT json_agg(ii ORDER BY ii.id ASC) FROM invoice_items ii WHERE ii.invoice_id = i.id),
               '[]'::json
             ) AS items
      FROM invoices i
      JOIN manifests m ON i.manifest_id = m.id
      LEFT JOIN users u ON i.issued_by = u.id
      ORDER BY i.created_at DESC
    `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ message: 'خطأ في جلب سجل الفواتير', error: err.message });
    }
});

// 5. إصدار فاتورة جديدة لبوليصة مع العملة (USD / SYP)
router.post('/invoices', authenticate, authorizeRoles('SUPER_ADMIN', 'ACCOUNTANT'), async(req, res) => {
    const { manifest_id, tax_rate, currency, items } = req.body;
    if (!manifest_id || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: 'يرجى اختيار البوليصة وإضافة بند واحد على الأقل' });
    }

    const curr = currency === 'SYP' ? 'SYP' : 'USD';
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        let subtotal = 0;
        const processedItems = items.map((item) => {
            const qty = parseFloat(item.quantity) || 0;
            const price = parseFloat(item.unit_price) || 0;
            const total = Number((qty * price).toFixed(2));
            subtotal += total;
            return {
                description_ar: item.description_ar,
                quantity: qty,
                unit_price: price,
                total_price: total
            };
        });

        subtotal = Number(subtotal.toFixed(2));
        const taxPct = parseFloat(tax_rate) || 0;
        const tax_amount = Number(((subtotal * taxPct) / 100).toFixed(2));
        const total_amount = Number((subtotal + tax_amount).toFixed(2));
        const invoice_number = `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

        const invRes = await client.query(
            `INSERT INTO invoices (invoice_number, manifest_id, subtotal, tax_amount, total_amount, currency, issued_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`, [invoice_number, manifest_id, subtotal, tax_amount, total_amount, curr, req.user.id]
        );
        const invoice = invRes.rows[0];

        for (const it of processedItems) {
            await client.query(
                `INSERT INTO invoice_items (invoice_id, description_ar, quantity, unit_price, total_price)
         VALUES ($1, $2, $3, $4, $5)`, [invoice.id, it.description_ar, it.quantity, it.unit_price, it.total_price]
            );
        }

        await logAudit(client, req.user.id, 'INSERT', 'invoices', invoice.id, null, { invoice_number, total_amount, currency: curr }, req.ip);

        await client.query('COMMIT');
        res.status(201).json(invoice);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: 'فشل إصدار الفاتورة', error: err.message });
    } finally {
        client.release();
    }
});

// 6. تحصيل / إلغاء فاتورة
router.patch('/invoices/:id/status', authenticate, authorizeRoles('SUPER_ADMIN', 'ACCOUNTANT'), async(req, res) => {
    const { id } = req.params;
    const { payment_status } = req.body;
    if (!['PAID', 'CANCELLED'].includes(payment_status)) {
        return res.status(400).json({ message: 'حالة دفع غير صالحة' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const isPaid = payment_status === 'PAID';
        const result = await client.query(
            `UPDATE invoices
       SET payment_status = $1,
           paid_at = $2
       WHERE id = $3 RETURNING *`, [payment_status, isPaid ? new Date() : null, id]
        );
        if (result.rows.length === 0) throw new Error('الفاتورة غير موجودة');

        await logAudit(client, req.user.id, 'UPDATE', 'invoices', id, null, { payment_status }, req.ip);
        await client.query('COMMIT');
        res.json(result.rows[0]);
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({ message: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;