const { Pool } = require('pg');

const dbUrl = process.env.DATABASE_URL || '';
const isLocal = dbUrl.includes('@postgres:') || dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');

const pool = new Pool({
    connectionString: dbUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
});

pool.on('error', (err) => {
    console.error('خطأ غير متوقع في الاتصال بقاعدة البيانات:', err);
});

module.exports = pool;
