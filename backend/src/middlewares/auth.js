const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const authenticate = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: 'غير مصرح بالدخول، يرجى تسجيل الدخول أولاً' });
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const userCheck = await pool.query('SELECT is_active FROM users WHERE id = $1', [decoded.id]);
        if (userCheck.rows.length === 0 || !userCheck.rows[0].is_active) {
            return res.status(401).json({ message: 'تم إيقاف هذا الحساب من قبل الإدارة' });
        }
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ message: 'جلسة العمل منتهية أو غير صالحة' });
    }
};

const authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ message: 'ليس لديك صلاحية تنفيذ هذا الإجراء' });
        }
        next();
    };
};

module.exports = { authenticate, authorizeRoles };
