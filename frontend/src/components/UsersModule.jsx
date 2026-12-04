import React, { useState, useEffect } from 'react';
import { UserPlus, Users, Shield, Power } from 'lucide-react';

const USERS_API = '/api/users';

export default function UsersModule({ token }) {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [form, setForm] = useState({
    full_name: '',
    username: '',
    password: '',
    role_id: ''
  });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [uRes, rRes] = await Promise.all([
        fetch(USERS_API, { headers }),
        fetch(`${USERS_API}/roles`, { headers })
      ]);
      const uData = await uRes.json();
      const rData = await rRes.json();
      setUsers(Array.isArray(uData) ? uData : []);
      setRoles(Array.isArray(rData) ? rData : []);
      if (!uRes.ok) showMsg('error', uData.message || 'غير مصرح لك بعرض المستخدمين');
    } catch (err) {
      showMsg('error', 'فشل الاتصال بخادم إدارة المستخدمين');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    const res = await fetch(USERS_API, {
      method: 'POST',
      headers,
      body: JSON.stringify(form)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    setForm({ full_name: '', username: '', password: '', role_id: '' });
    showMsg('success', `تم إنشاء حساب الموظف (${data.username}) بنجاح`);
    loadData();
  };

  const handleToggleStatus = async (id) => {
    const res = await fetch(`${USERS_API}/${id}/toggle-status`, {
      method: 'PATCH',
      headers
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    showMsg('success', data.is_active ? 'تم تفعيل حساب الموظف' : 'تم إيقاف حساب الموظف');
    loadData();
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

      <div style={st.card}>
        <h4 style={st.cardTitle}><UserPlus size={18} /> إضافة حساب موظف جديد وتحديد صلاحياته</h4>
        <form onSubmit={handleCreateUser} style={st.formGrid}>
          <input
            style={st.input}
            placeholder="الاسم الكامل للموظف"
            value={form.full_name}
            onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            required
          />
          <input
            style={st.input}
            placeholder="اسم المستخدم للدخول (إنجليزي)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            required
          />
          <input
            style={st.input}
            type="password"
            placeholder="كلمة المرور الأولية"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
          <select
            style={st.input}
            value={form.role_id}
            onChange={(e) => setForm({ ...form, role_id: e.target.value })}
            required
          >
            <option value="">-- اختر القسم / الدور الوظيفي --</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name_ar} ({r.code})
              </option>
            ))}
          </select>
          <button type="submit" style={st.btnPrimary}>إنشاء الحساب</button>
        </form>
      </div>

      <div style={st.card}>
        <h4 style={st.cardTitle}><Users size={18} /> سجل الموظفين والصلاحيات ({users.length})</h4>
        <table style={st.table}>
          <thead>
            <tr>
              <th style={st.th}>الاسم الكامل</th>
              <th style={st.th}>اسم المستخدم</th>
              <th style={st.th}>الدور الوظيفي</th>
              <th style={st.th}>حالة الحساب</th>
              <th style={st.th}>إجراء</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td style={st.td}><strong>{u.full_name}</strong></td>
                <td style={st.td}><code>{u.username}</code></td>
                <td style={st.td}>
                  <span style={st.roleBadge}><Shield size={13} /> {u.role_name_ar} ({u.role_code})</span>
                </td>
                <td style={st.td}>
                  <span style={{
                    ...st.badge,
                    backgroundColor: u.is_active ? '#dcfce7' : '#fee2e2',
                    color: u.is_active ? '#15803d' : '#b91c1c',
                  }}>
                    {u.is_active ? 'نشط' : 'موقوف'}
                  </span>
                </td>
                <td style={st.td}>
                  <button
                    onClick={() => handleToggleStatus(u.id)}
                    style={{
                      ...st.actionBtn,
                      backgroundColor: u.is_active ? '#fee2e2' : '#dcfce7',
                      color: u.is_active ? '#b91c1c' : '#15803d'
                    }}
                  >
                    <Power size={14} /> {u.is_active ? 'إيقاف' : 'تفعيل'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const st = {
  card: { backgroundColor: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  cardTitle: { margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', alignItems: 'center' },
  input: { padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  btnPrimary: {
    backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px',
    padding: '10px 16px', fontWeight: 'bold', cursor: 'pointer'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  roleBadge: {
    display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#e0f2fe',
    color: '#0369a1', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold'
  },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' },
  actionBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '5px', border: 'none',
    padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
  }
};