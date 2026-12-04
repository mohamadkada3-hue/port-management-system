import React, { useState, useEffect } from 'react';
import { ShieldCheck, Plus, History, Power } from 'lucide-react';

const SEC_API = '/api/security';

export default function SecurityModule({ token }) {
  const [subTab, setSubTab] = useState('templates');
  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [form, setForm] = useState({
    code: '',
    title_ar: '',
    requires_customs_clearance: true,
    requires_payment: true
  });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      const [tRes, lRes] = await Promise.all([
        fetch(`${SEC_API}/templates`, { headers }),
        fetch(`${SEC_API}/audit-logs`, { headers })
      ]);
      const [tData, lData] = await Promise.all([tRes.json(), lRes.json()]);
      setTemplates(Array.isArray(tData) ? tData : []);
      setLogs(Array.isArray(lData) ? lData : []);
    } catch (err) {
      showMsg('error', 'فشل تحميل بيانات الأمن والتدقيق');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleAddTemplate = async (e) => {
    e.preventDefault();
    const res = await fetch(`${SEC_API}/templates`, {
      method: 'POST',
      headers,
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'تعذر إنشاء قالب التصريح');

    showMsg('success', `تم إضافة قالب التصريح (${data.title_ar}) بنجاح`);
    setForm({ code: '', title_ar: '', requires_customs_clearance: true, requires_payment: true });
    loadAll();
  };

  const handleToggle = async (id, title) => {
    const res = await fetch(`${SEC_API}/templates/${id}/toggle`, {
      method: 'PATCH',
      headers
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    showMsg('success', `تم ${data.is_active ? 'تفعيل' : 'إيقاف'} قالب التصريح (${title})`);
    loadAll();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {msg.text && (
        <div style={{
          padding: '12px 16px', borderRadius: '8px', fontSize: '14px',
          backgroundColor: msg.type === 'error' ? '#fee2e2' : '#dcfce7',
          color: msg.type === 'error' ? '#b91c1c' : '#15803d',
        }}>
          {msg.text}
        </div>
      )}

      {/* أزرار التبديل */}
      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={() => setSubTab('templates')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'templates' ? '#0284c7' : '#fff', color: subTab === 'templates' ? '#fff' : '#334155' }}
        >
          <ShieldCheck size={16} /> قوالب التصاريح الديناميكية ({templates.length})
        </button>
        <button
          onClick={() => setSubTab('audit')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'audit' ? '#0284c7' : '#fff', color: subTab === 'audit' ? '#fff' : '#334155' }}
        >
          <History size={16} /> سجل التدقيق والرقابة الأمنية ({logs.length})
        </button>
      </div>

      {subTab === 'templates' ? (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><ShieldCheck size={18} /> إنشاء نوع تصريح دخول/خروج جديد</h4>
            <form onSubmit={handleAddTemplate} style={st.row}>
              <input
                style={st.input}
                placeholder="الرمز البرمجي (مثل: VISITOR_PASS)"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
              />
              <input
                style={{ ...st.input, flex: 2 }}
                placeholder="اسم التصريح بالعربية (مثل: تصريح دخول مخلص جمركي / وفد)"
                value={form.title_ar}
                onChange={(e) => setForm({ ...form, title_ar: e.target.value })}
                required
              />
              <label style={st.chkLabel}>
                <input
                  type="checkbox"
                  checked={form.requires_customs_clearance}
                  onChange={(e) => setForm({ ...form, requires_customs_clearance: e.target.checked })}
                />
                يتطلب إفراجاً جمركياً
              </label>
              <label style={st.chkLabel}>
                <input
                  type="checkbox"
                  checked={form.requires_payment}
                  onChange={(e) => setForm({ ...form, requires_payment: e.target.checked })}
                />
                يتطلب سداداً مالياً
              </label>
              <button type="submit" style={st.btn}><Plus size={15} /> إضافة القالب</button>
            </form>
          </div>

          <div style={st.card}>
            <h4 style={st.cardTitle}>قوالب التصاريح المعتمدة في البوابات ({templates.length})</h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={st.table}>
                <thead>
                  <tr>
                    <th style={st.th}>الرمز</th>
                    <th style={st.th}>عنوان التصريح</th>
                    <th style={st.th}>شرط الإفراج الجمركي</th>
                    <th style={st.th}>شرط السداد المالي</th>
                    <th style={st.th}>الحالة</th>
                    <th style={st.th}>إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {templates.map((t) => (
                    <tr key={t.id}>
                      <td style={st.td}><code>{t.code}</code></td>
                      <td style={st.td}><strong>{t.title_ar}</strong></td>
                      <td style={st.td}>{t.requires_customs_clearance ? 'إلزامي' : 'غير مطلوب'}</td>
                      <td style={st.td}>{t.requires_payment ? 'إلزامي' : 'غير مطلوب'}</td>
                      <td style={st.td}>
                        {t.is_active
                          ? <span style={{ ...st.badge, backgroundColor: '#dcfce7', color: '#15803d' }}>مفعل</span>
                          : <span style={{ ...st.badge, backgroundColor: '#fee2e2', color: '#b91c1c' }}>موقوف</span>}
                      </td>
                      <td style={st.td}>
                        <button
                          onClick={() => handleToggle(t.id, t.title_ar)}
                          style={{
                            ...st.actBtn,
                            backgroundColor: t.is_active ? '#fee2e2' : '#dcfce7',
                            color: t.is_active ? '#b91c1c' : '#15803d'
                          }}
                        >
                          <Power size={13} /> {t.is_active ? 'تعطيل' : 'تفعيل'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div style={st.card}>
          <h4 style={st.cardTitle}><History size={18} /> سجل التدقيق الأمني للعمليات (آخر 100 حركة)</h4>
          <div style={{ overflowX: 'auto' }}>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>التوقيت</th>
                  <th style={st.th}>الموظف المنفذ</th>
                  <th style={st.th}>نوع الإجراء</th>
                  <th style={st.th}>القسم / الجدول</th>
                  <th style={st.th}>تفاصيل الحركة</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr><td colSpan="5" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>لا توجد حركات مسجلة في سجل التدقيق بعد.</td></tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td style={st.td} dir="ltr">{new Date(l.created_at).toLocaleString('ar-SY')}</td>
                      <td style={st.td}><strong>{l.user_full_name || 'النظام'}</strong></td>
                      <td style={st.td}>
                        <span style={{ ...st.badge, backgroundColor: '#e0f2fe', color: '#0369a1' }}>{l.action}</span>
                      </td>
                      <td style={st.td}><code>{l.table_name}</code></td>
                      <td style={st.td}>
                        <code style={{ fontSize: '12px', color: '#475569' }}>
                          {l.new_values ? JSON.stringify(l.new_values) : '—'}
                        </code>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const st = {
  tabBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px',
    border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px'
  },
  card: { backgroundColor: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  cardTitle: { margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' },
  row: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' },
  input: { padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  chkLabel: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#334155', cursor: 'pointer' },
  btn: {
    display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#0284c7',
    color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' },
  actBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none',
    padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
  }
};