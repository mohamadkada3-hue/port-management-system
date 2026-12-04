import React, { useState, useEffect } from 'react';
import { Wrench, Plus, Clock, AlertTriangle, CheckCircle2, PlayCircle } from 'lucide-react';

const EQ_API = '/api/equipment';
const CUSTOMS_API = '/api/customs';

const TYPE_LABELS = {
  CRANE: 'رافعة رصيف / ساحة (Crane)',
  FORKLIFT: 'رافعة شوكية (Forklift)',
  INTERNAL_TRUCK: 'شاحنة نقل داخلي (Internal Truck)'
};

export default function EquipmentModule({ token }) {
  const [equipmentList, setEquipmentList] = useState([]);
  const [logs, setLogs] = useState([]);
  const [manifests, setManifests] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // نموذج إضافة معدة
  const [eqForm, setEqForm] = useState({
    code: '',
    name_ar: '',
    equipment_type: 'CRANE',
    hourly_rate: '',
    maintenance_interval_hours: 500
  });

  // نموذج تسجيل ساعات تشغيل
  const [logForm, setLogForm] = useState({
    equipment_id: '',
    manifest_id: '',
    hours_worked: ''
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
      const [eRes, lRes, mRes] = await Promise.all([
        fetch(EQ_API, { headers }),
        fetch(`${EQ_API}/logs`, { headers }),
        fetch(`${CUSTOMS_API}/manifests`, { headers })
      ]);
      const [eData, lData, mData] = await Promise.all([eRes.json(), lRes.json(), mRes.json()]);
      setEquipmentList(Array.isArray(eData) ? eData : []);
      setLogs(Array.isArray(lData) ? lData : []);
      setManifests(Array.isArray(mData) ? mData : []);
    } catch (err) {
      showMsg('error', 'فشل تحميل بيانات المعدات');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleAddEquipment = async (e) => {
    e.preventDefault();
    const res = await fetch(EQ_API, {
      method: 'POST',
      headers,
      body: JSON.stringify(eqForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'تعذر إضافة المعدة');

    showMsg('success', `تمت إضافة المعدة (${data.name_ar}) برمز ${data.code}`);
    setEqForm({ code: '', name_ar: '', equipment_type: 'CRANE', hourly_rate: '', maintenance_interval_hours: 500 });
    loadAll();
  };

  const handleStatusChange = async (id, name, status) => {
    const res = await fetch(`${EQ_API}/${id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    showMsg('success', `تم تحديث حالة (${name}) بنجاح`);
    loadAll();
  };

  const handleLogHours = async (e) => {
    e.preventDefault();
    const res = await fetch(`${EQ_API}/logs`, {
      method: 'POST',
      headers,
      body: JSON.stringify(logForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'تعذر تسجيل ساعات التشغيل');

    showMsg('success', 'تم تسجيل ساعات التشغيل وإضافتها للعداد التراكمي للمعدة');
    setLogForm({ equipment_id: '', manifest_id: '', hours_worked: '' });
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

      {/* 1. إضافة معدة أو آلية جديدة */}
      <div style={st.card}>
        <h4 style={st.cardTitle}><Wrench size={18} /> تسجيل معدة أو آلية مرفئية جديدة</h4>
        <form onSubmit={handleAddEquipment} style={st.row}>
          <input
            style={st.input}
            placeholder="رمز المعدة (مثال: CRN-01)"
            value={eqForm.code}
            onChange={(e) => setEqForm({ ...eqForm, code: e.target.value })}
            required
          />
          <input
            style={{ ...st.input, flex: 2 }}
            placeholder="اسم المعدة (مثال: رافعة رصيف جسرية 1)"
            value={eqForm.name_ar}
            onChange={(e) => setEqForm({ ...eqForm, name_ar: e.target.value })}
            required
          />
          <select
            style={st.input}
            value={eqForm.equipment_type}
            onChange={(e) => setEqForm({ ...eqForm, equipment_type: e.target.value })}
          >
            <option value="CRANE">رافعة (CRANE)</option>
            <option value="FORKLIFT">رافعة شوكية (FORKLIFT)</option>
            <option value="INTERNAL_TRUCK">شاحنة داخلية (INTERNAL_TRUCK)</option>
          </select>
          <input
            type="number"
            step="0.01"
            style={st.input}
            placeholder="أجر الساعة"
            value={eqForm.hourly_rate}
            onChange={(e) => setEqForm({ ...eqForm, hourly_rate: e.target.value })}
            required
          />
          <input
            type="number"
            style={st.input}
            placeholder="فاصل الصيانة (ساعة)"
            value={eqForm.maintenance_interval_hours}
            onChange={(e) => setEqForm({ ...eqForm, maintenance_interval_hours: e.target.value })}
            required
          />
          <button type="submit" style={st.btn}><Plus size={15} /> إضافة المعدة</button>
        </form>
      </div>

      {/* 2. جدول أسطول المعدات ومؤشر الصيانة */}
      <div style={st.card}>
        <h4 style={st.cardTitle}>أسطول المعدات والآليات ({equipmentList.length})</h4>
        <div style={{ overflowX: 'auto' }}>
          <table style={st.table}>
            <thead>
              <tr>
                <th style={st.th}>الرمز</th>
                <th style={st.th}>اسم المعدة ونوعها</th>
                <th style={st.th}>أجر الساعة</th>
                <th style={st.th}>ساعات التشغيل / حد الصيانة</th>
                <th style={st.th}>الحالة التشغيلية</th>
                <th style={st.th}>تغيير الحالة</th>
              </tr>
            </thead>
            <tbody>
              {equipmentList.length === 0 ? (
                <tr><td colSpan="6" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>لا توجد معدات مسجلة بعد.</td></tr>
              ) : (
                equipmentList.map((eq) => {
                  const totalHrs = parseFloat(eq.total_operating_hours) || 0;
                  const interval = parseFloat(eq.maintenance_interval_hours) || 500;
                  const needsService = totalHrs >= interval;
                  return (
                    <tr key={eq.id}>
                      <td style={st.td}><strong>{eq.code}</strong></td>
                      <td style={st.td}>
                        <div><strong>{eq.name_ar}</strong></div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{TYPE_LABELS[eq.equipment_type] || eq.equipment_type}</div>
                      </td>
                      <td style={st.td}>{Number(eq.hourly_rate).toLocaleString()} / ساعة</td>
                      <td style={st.td}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong>{totalHrs}</strong> / {interval} ساعة
                          {needsService && (
                            <span style={{ ...st.badge, backgroundColor: '#fee2e2', color: '#b91c1c', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <AlertTriangle size={12} /> مستحقة للصيانة
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={st.td}>
                        {eq.status === 'ACTIVE' && <span style={{ ...st.badge, backgroundColor: '#dcfce7', color: '#15803d' }}>متاحة للعمل</span>}
                        {eq.status === 'IN_USE' && <span style={{ ...st.badge, backgroundColor: '#e0f2fe', color: '#0369a1' }}>قيد التشغيل</span>}
                        {eq.status === 'MAINTENANCE' && <span style={{ ...st.badge, backgroundColor: '#fee2e2', color: '#b91c1c' }}>في الصيانة</span>}
                      </td>
                      <td style={st.td}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {eq.status !== 'ACTIVE' && (
                            <button onClick={() => handleStatusChange(eq.id, eq.name_ar, 'ACTIVE')} style={{ ...st.actBtn, backgroundColor: '#dcfce7', color: '#15803d' }}>
                              <CheckCircle2 size={13} /> إتاحة
                            </button>
                          )}
                          {eq.status !== 'IN_USE' && eq.status !== 'MAINTENANCE' && (
                            <button onClick={() => handleStatusChange(eq.id, eq.name_ar, 'IN_USE')} style={{ ...st.actBtn, backgroundColor: '#e0f2fe', color: '#0369a1' }}>
                              <PlayCircle size={13} /> تشغيل
                            </button>
                          )}
                          {eq.status !== 'MAINTENANCE' && (
                            <button onClick={() => handleStatusChange(eq.id, eq.name_ar, 'MAINTENANCE')} style={{ ...st.actBtn, backgroundColor: '#fee2e2', color: '#b91c1c' }}>
                              <Wrench size={13} /> صيانة
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. تسجيل ساعات تشغيل معدة على بوليصة */}
      <div style={st.card}>
        <h4 style={st.cardTitle}><Clock size={18} /> قيد ساعات تشغيل معدة على بوليصة شحن</h4>
        <form onSubmit={handleLogHours} style={{ ...st.row, marginBottom: '20px' }}>
          <select
            style={{ ...st.input, flex: 1 }}
            value={logForm.equipment_id}
            onChange={(e) => setLogForm({ ...logForm, equipment_id: e.target.value })}
            required
          >
            <option value="">-- اختر المعدة / الآلية --</option>
            {equipmentList.filter((e) => e.status !== 'MAINTENANCE').map((e) => (
              <option key={e.id} value={e.id}>{e.code} — {e.name_ar} ({e.hourly_rate}/ساعة)</option>
            ))}
          </select>

          <select
            style={{ ...st.input, flex: 1 }}
            value={logForm.manifest_id}
            onChange={(e) => setLogForm({ ...logForm, manifest_id: e.target.value })}
            required
          >
            <option value="">-- اختر البوليصة المستفيدة --</option>
            {manifests.map((m) => (
              <option key={m.id} value={m.id}>{m.bl_number} — {m.consignee_name}</option>
            ))}
          </select>

          <input
            type="number"
            step="0.25"
            min="0.25"
            style={st.input}
            placeholder="عدد ساعات العمل"
            value={logForm.hours_worked}
            onChange={(e) => setLogForm({ ...logForm, hours_worked: e.target.value })}
            required
          />
          <button type="submit" style={st.btn}>تسجيل ساعات التشغيل</button>
        </form>

        <table style={st.table}>
          <thead>
            <tr>
              <th style={st.th}>المعدة</th>
              <th style={st.th}>البوليصة / المستورد</th>
              <th style={st.th}>ساعات العمل</th>
              <th style={st.th}>التكلفة التقديرية</th>
              <th style={st.th}>المسؤول / التاريخ</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan="5" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>لا توجد قيود تشغيل مسجلة بعد.</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td style={st.td}><strong>{l.equipment_code}</strong> — {l.equipment_name}</td>
                  <td style={st.td}>{l.bl_number} ({l.consignee_name})</td>
                  <td style={st.td}>{l.hours_worked} ساعة</td>
                  <td style={st.td}><strong>{Number(l.total_cost).toLocaleString()}</strong></td>
                  <td style={st.td}>{l.logged_by_name} — {new Date(l.logged_at).toLocaleString('ar-SY')}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const st = {
  card: { backgroundColor: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  cardTitle: { margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' },
  row: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' },
  input: { padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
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