import React, { useState, useEffect } from 'react';
import { FileCheck, Search, ShieldAlert, CheckCircle2, Clock } from 'lucide-react';

const CUSTOMS_API = '/api/customs';

const STATUS_MAP = {
  PENDING: { label: 'بانتظار المراجعة', bg: '#f1f5f9', color: '#475569' },
  INSPECTING: { label: 'قيد المعاينة والتفتيش', bg: '#fef3c7', color: '#b45309' },
  CLEARED: { label: 'مفرج عنها جمركياً', bg: '#dcfce7', color: '#15803d' },
  HOLD: { label: 'حجز / إيقاف جمركي', bg: '#fee2e2', color: '#b91c1c' }
};

export default function CustomsModule({ token }) {
  const [manifests, setManifests] = useState([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`
  };

  useEffect(() => {
    loadManifests();
  }, []);

  const loadManifests = async () => {
    try {
      const res = await fetch(`${CUSTOMS_API}/manifests`, { headers });
      const data = await res.json();
      setManifests(Array.isArray(data) ? data : []);
    } catch (err) {
      showMsg('error', 'فشل الاتصال بخادم الجمارك');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleStatusChange = async (id, blNumber, newStatus) => {
    const res = await fetch(`${CUSTOMS_API}/manifests/${id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ customs_status: newStatus })
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'غير مصرح لك بتنفيذ هذا الإجراء');

    showMsg('success', `تم تحديث الحالة الجمركية للبوليصة (${blNumber}) إلى: ${STATUS_MAP[newStatus].label}`);
    loadManifests();
  };

  const filtered = manifests.filter((m) => {
    const matchesStatus = filterStatus === 'ALL' || m.customs_status === filterStatus;
    const q = searchTerm.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.bl_number?.toLowerCase().includes(q) ||
      m.consignee_name?.toLowerCase().includes(q) ||
      m.container_numbers?.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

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
        <div style={st.toolbar}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', right: '12px', top: '12px', color: '#94a3b8' }} />
            <input
              style={{ ...st.input, width: '100%', paddingRight: '36px', boxSizing: 'border-box' }}
              placeholder="ابحث برقم البوليصة (B/L)، اسم التاجر، أو رقم الحاوية..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: `الكل (${manifests.length})` },
              { id: 'PENDING', label: 'بانتظار المراجعة' },
              { id: 'INSPECTING', label: 'قيد المعاينة' },
              { id: 'CLEARED', label: 'مفرج عنها' },
              { id: 'HOLD', label: 'محجوزة' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterStatus(f.id)}
                style={{
                  ...st.filterBtn,
                  backgroundColor: filterStatus === f.id ? '#0284c7' : '#f1f5f9',
                  color: filterStatus === f.id ? '#fff' : '#334155'
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={st.card}>
        <h4 style={st.cardTitle}><FileCheck size={18} /> سجل البوالص الجمركية وحالة الإفراج ({filtered.length})</h4>
        <div style={{ overflowX: 'auto' }}>
          <table style={st.table}>
            <thead>
              <tr>
                <th style={st.th}>رقم البوليصة (B/L)</th>
                <th style={st.th}>المستورد / التاجر</th>
                <th style={st.th}>السفينة / الرحلة</th>
                <th style={st.th}>محتوى البوليصة</th>
                <th style={st.th}>الحالة الجمركية</th>
                <th style={st.th}>المعتمد / وقت الإفراج</th>
                <th style={st.th}>الإجراء الجمركي</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>
                    لا توجد بوالص مطابقة للبحث. (تُنشأ البوالص تلقائياً عند تفريغ حاويات أو بضائع في قسم الساحات والمستودعات).
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const stInfo = STATUS_MAP[m.customs_status] || STATUS_MAP.PENDING;
                  return (
                    <tr key={m.id}>
                      <td style={st.td}><strong>{m.bl_number}</strong></td>
                      <td style={st.td}>{m.consignee_name}</td>
                      <td style={st.td}>{m.vessel_name ? `${m.vessel_name} (${m.voyage_number})` : '—'}</td>
                      <td style={st.td}>
                        {m.cargo_category === 'CONTAINER' ? (
                          <div>
                            <span style={st.typeTag}>حاويات ({m.containers_count})</span>
                            <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>{m.container_numbers}</div>
                          </div>
                        ) : (
                          <div>
                            <span style={{ ...st.typeTag, backgroundColor: '#fef3c7', color: '#92400e' }}>
                              سائبة ({Number(m.bulk_weight_tons).toLocaleString()} طن)
                            </span>
                            <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>{m.bulk_descriptions}</div>
                          </div>
                        )}
                      </td>
                      <td style={st.td}>
                        <span style={{ ...st.badge, backgroundColor: stInfo.bg, color: stInfo.color }}>
                          {stInfo.label}
                        </span>
                      </td>
                      <td style={st.td}>
                        {m.customs_status === 'CLEARED' ? (
                          <div style={{ fontSize: '12px' }}>
                            <div><strong>{m.cleared_by_name || 'موظف الجمارك'}</strong></div>
                            <div style={{ color: '#64748b' }}>
                              {m.customs_cleared_at ? new Date(m.customs_cleared_at).toLocaleString('ar-SY') : ''}
                            </div>
                          </div>
                        ) : '—'}
                      </td>
                      <td style={st.td}>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {m.customs_status !== 'INSPECTING' && m.customs_status !== 'CLEARED' && (
                            <button
                              onClick={() => handleStatusChange(m.id, m.bl_number, 'INSPECTING')}
                              style={{ ...st.actBtn, backgroundColor: '#fef3c7', color: '#b45309' }}
                            >
                              <Clock size={13} /> معاينة
                            </button>
                          )}
                          {m.customs_status !== 'CLEARED' && (
                            <button
                              onClick={() => handleStatusChange(m.id, m.bl_number, 'CLEARED')}
                              style={{ ...st.actBtn, backgroundColor: '#dcfce7', color: '#15803d' }}
                            >
                              <CheckCircle2 size={13} /> إفراج
                            </button>
                          )}
                          {m.customs_status !== 'HOLD' && (
                            <button
                              onClick={() => handleStatusChange(m.id, m.bl_number, 'HOLD')}
                              style={{ ...st.actBtn, backgroundColor: '#fee2e2', color: '#b91c1c' }}
                            >
                              <ShieldAlert size={13} /> حجز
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
    </div>
  );
}

const st = {
  card: { backgroundColor: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  cardTitle: { margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' },
  toolbar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' },
  input: { padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  filterBtn: { border: 'none', padding: '8px 14px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: 'bold' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px', verticalAlign: 'middle' },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold', display: 'inline-block' },
  typeTag: { backgroundColor: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '4px', fontSize: '12px', fontWeight: 'bold' },
  actBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none',
    padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
  }
};