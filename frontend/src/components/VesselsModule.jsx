import React, { useState, useEffect } from 'react';
import { Anchor, Ship, CalendarClock, PlusCircle, CheckCircle2, Navigation } from 'lucide-react';

const API_URL = '/api/marine';

export default function VesselsModule({ token, onDataChanged }) {
  const [subTab, setSubTab] = useState('voyages'); // voyages | berths | vessels
  const [berths, setBerths] = useState([]);
  const [vessels, setVessels] = useState([]);
  const [voyages, setVoyages] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  // نماذج الإدخال
  const [berthForm, setBerthForm] = useState({ berth_number: '', max_length_meters: '', max_draft_meters: '' });
  const [vesselForm, setVesselForm] = useState({ imo_number: '', name: '', flag_country: '', length_meters: '', draft_meters: '', gross_tonnage: '' });
  const [voyageForm, setVoyageForm] = useState({ voyage_number: '', vessel_id: '', berth_id: '', eta: '', pilotage_used: true, towage_count: 1 });

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      const [bRes, vRes, voyRes] = await Promise.all([
        fetch(`${API_URL}/berths`, { headers }),
        fetch(`${API_URL}/vessels`, { headers }),
        fetch(`${API_URL}/voyages`, { headers }),
      ]);
      setBerths(await bRes.json());
      setVessels(await vRes.json());
      setVoyages(await voyRes.json());
    } catch (err) {
      showMsg('error', 'فشل تحميل بيانات العمليات البحرية');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleCreateBerth = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_URL}/berths`, { method: 'POST', headers, body: JSON.stringify(berthForm) });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setBerthForm({ berth_number: '', max_length_meters: '', max_draft_meters: '' });
    showMsg('success', 'تمت إضافة الرصيف بنجاح');
    loadAll();
  };

  const handleCreateVessel = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_URL}/vessels`, { method: 'POST', headers, body: JSON.stringify(vesselForm) });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setVesselForm({ imo_number: '', name: '', flag_country: '', length_meters: '', draft_meters: '', gross_tonnage: '' });
    showMsg('success', 'تم تسجيل السفينة بنجاح');
    loadAll();
  };

  const handleCreateVoyage = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_URL}/voyages`, { method: 'POST', headers, body: JSON.stringify(voyageForm) });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setVoyageForm({ voyage_number: '', vessel_id: '', berth_id: '', eta: '', pilotage_used: true, towage_count: 1 });
    showMsg('success', 'تمت جدولة الرحلة وحجز الرصيف بنجاح');
    loadAll();
  };

  const updateVoyageStatus = async (id, status) => {
    const res = await fetch(`${API_URL}/voyages/${id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    showMsg('success', status === 'BERTHED' ? 'تم تأكيد رسو السفينة وتفعيل الرصيف' : 'تم تسجيل مغادرة السفينة وتحرير الرصيف');
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* شريط التبويبات الفرعية */}
      <div style={st.tabBar}>
        <button onClick={() => setSubTab('voyages')} style={subTab === 'voyages' ? st.activeTab : st.tab}>
          <CalendarClock size={18} /> جدول الرحلات والرسو ({voyages.length})
        </button>
        <button onClick={() => setSubTab('berths')} style={subTab === 'berths' ? st.activeTab : st.tab}>
          <Anchor size={18} /> الأرصفة البحرية ({berths.length})
        </button>
        <button onClick={() => setSubTab('vessels')} style={subTab === 'vessels' ? st.activeTab : st.tab}>
          <Ship size={18} /> سجل السفن ({vessels.length})
        </button>
      </div>

      {msg.text && (
        <div style={{
          padding: '12px 16px', borderRadius: '8px', fontSize: '14px',
          backgroundColor: msg.type === 'error' ? '#fee2e2' : '#dcfce7',
          color: msg.type === 'error' ? '#b91c1c' : '#15803d',
        }}>
          {msg.text}
        </div>
      )}

      {/* 1. تبويب الرحلات البحرية */}
      {subTab === 'voyages' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><PlusCircle size={18} /> جدولة رحلة بحرية جديدة وتخصيص رصيف</h4>
            <form onSubmit={handleCreateVoyage} style={st.formGrid}>
              <input style={st.input} placeholder="رقم الرحلة (مثال: VOY-2026-01)" value={voyageForm.voyage_number}
                onChange={(e) => setVoyageForm({ ...voyageForm, voyage_number: e.target.value })} required />
              <select style={st.input} value={voyageForm.vessel_id}
                onChange={(e) => setVoyageForm({ ...voyageForm, vessel_id: e.target.value })} required>
                <option value="">-- اختر السفينة --</option>
                {vessels.map((v) => (
                  <option key={v.id} value={v.id}>{v.name} (طول {v.length_meters}م / غاطس {v.draft_meters}م)</option>
                ))}
              </select>
              <select style={st.input} value={voyageForm.berth_id}
                onChange={(e) => setVoyageForm({ ...voyageForm, berth_id: e.target.value })} required>
                <option value="">-- اختر الرصيف المتاح --</option>
                {berths.filter((b) => b.status === 'AVAILABLE').map((b) => (
                  <option key={b.id} value={b.id}>رصيف {b.berth_number} (أقصى طول {b.max_length_meters}م / عمق {b.max_draft_meters}م)</option>
                ))}
              </select>
              <input style={st.input} type="datetime-local" value={voyageForm.eta}
                onChange={(e) => setVoyageForm({ ...voyageForm, eta: e.target.value })} required />
              <input style={st.input} type="number" min="0" placeholder="عدد القاطرات" value={voyageForm.towage_count}
                onChange={(e) => setVoyageForm({ ...voyageForm, towage_count: e.target.value })} />
              <button type="submit" style={st.btnPrimary}>حجز الرصيف وجدولة الرحلة</button>
            </form>
          </div>

          <div style={st.card}>
            <h4 style={st.cardTitle}>حركة السفن والرحلات الحالية</h4>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>رقم الرحلة</th>
                  <th style={st.th}>السفينة (IMO)</th>
                  <th style={st.th}>الرصيف</th>
                  <th style={st.th}>الوصول المتوقع (ETA)</th>
                  <th style={st.th}>الحالة</th>
                  <th style={st.th}>إجراءات برج المراقبة</th>
                </tr>
              </thead>
              <tbody>
                {voyages.map((v) => (
                  <tr key={v.id}>
                    <td style={st.td}><strong>{v.voyage_number}</strong></td>
                    <td style={st.td}>{v.vessel_name} ({v.imo_number})</td>
                    <td style={st.td}>رصيف {v.berth_number}</td>
                    <td style={st.td}>{new Date(v.eta).toLocaleString('ar-SY')}</td>
                    <td style={st.td}>
                      <span style={{
                        ...st.badge,
                        backgroundColor: v.status === 'BERTHED' ? '#dbeafe' : v.status === 'DEPARTED' ? '#f1f5f9' : '#fef3c7',
                        color: v.status === 'BERTHED' ? '#1d4ed8' : v.status === 'DEPARTED' ? '#475569' : '#b45309',
                      }}>
                        {v.status === 'SCHEDULED' ? 'مجدولة' : v.status === 'BERTHED' ? 'راسية على الرصيف' : 'غادرت الميناء'}
                      </span>
                    </td>
                    <td style={st.td}>
                      {v.status === 'SCHEDULED' && (
                        <button onClick={() => updateVoyageStatus(v.id, 'BERTHED')} style={st.btnSuccess}>
                          <CheckCircle2 size={14} /> تأكيد الرسو الفعلي
                        </button>
                      )}
                      {v.status === 'BERTHED' && (
                        <button onClick={() => updateVoyageStatus(v.id, 'DEPARTED')} style={st.btnDark}>
                          <Navigation size={14} /> تسجيل المغادرة
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 2. تبويب الأرصفة */}
      {subTab === 'berths' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}>تعريف رصيف جديد في الميناء</h4>
            <form onSubmit={handleCreateBerth} style={st.formGrid}>
              <input style={st.input} placeholder="رقم/رمز الرصيف (مثال: B-01)" value={berthForm.berth_number}
                onChange={(e) => setBerthForm({ ...berthForm, berth_number: e.target.value })} required />
              <input style={st.input} type="number" step="0.1" placeholder="أقصى طول مسموح (متر)" value={berthForm.max_length_meters}
                onChange={(e) => setBerthForm({ ...berthForm, max_length_meters: e.target.value })} required />
              <input style={st.input} type="number" step="0.1" placeholder="أقصى غاطس / عمق (متر)" value={berthForm.max_draft_meters}
                onChange={(e) => setBerthForm({ ...berthForm, max_draft_meters: e.target.value })} required />
              <button type="submit" style={st.btnPrimary}>إضافة الرصيف</button>
            </form>
          </div>

          <div style={st.card}>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>رقم الرصيف</th>
                  <th style={st.th}>أقصى طول (متر)</th>
                  <th style={st.th}>العمق / الغاطس (متر)</th>
                  <th style={st.th}>الحالة التشغيلية</th>
                </tr>
              </thead>
              <tbody>
                {berths.map((b) => (
                  <tr key={b.id}>
                    <td style={st.td}><strong>{b.berth_number}</strong></td>
                    <td style={st.td}>{b.max_length_meters} م</td>
                    <td style={st.td}>{b.max_draft_meters} م</td>
                    <td style={st.td}>
                      <span style={{
                        ...st.badge,
                        backgroundColor: b.status === 'AVAILABLE' ? '#dcfce7' : '#fee2e2',
                        color: b.status === 'AVAILABLE' ? '#15803d' : '#b91c1c',
                      }}>
                        {b.status === 'AVAILABLE' ? 'متاح للرسو' : 'مشغول بسفينة'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 3. تبويب سجل السفن */}
      {subTab === 'vessels' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}>تسجيل سفينة جديدة في قاعدة البيانات</h4>
            <form onSubmit={handleCreateVessel} style={st.formGrid}>
              <input style={st.input} placeholder="رقم IMO الدولي" value={vesselForm.imo_number}
                onChange={(e) => setVesselForm({ ...vesselForm, imo_number: e.target.value })} required />
              <input style={st.input} placeholder="اسم السفينة" value={vesselForm.name}
                onChange={(e) => setVesselForm({ ...vesselForm, name: e.target.value })} required />
              <input style={st.input} placeholder="دولة العلم" value={vesselForm.flag_country}
                onChange={(e) => setVesselForm({ ...vesselForm, flag_country: e.target.value })} />
              <input style={st.input} type="number" step="0.1" placeholder="طول السفينة (متر)" value={vesselForm.length_meters}
                onChange={(e) => setVesselForm({ ...vesselForm, length_meters: e.target.value })} required />
              <input style={st.input} type="number" step="0.1" placeholder="غاطس السفينة (متر)" value={vesselForm.draft_meters}
                onChange={(e) => setVesselForm({ ...vesselForm, draft_meters: e.target.value })} required />
              <input style={st.input} type="number" step="0.1" placeholder="الحمولة الكلية (طن)" value={vesselForm.gross_tonnage}
                onChange={(e) => setVesselForm({ ...vesselForm, gross_tonnage: e.target.value })} required />
              <button type="submit" style={st.btnPrimary}>حفظ بيانات السفينة</button>
            </form>
          </div>

          <div style={st.card}>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>رقم IMO</th>
                  <th style={st.th}>اسم السفينة</th>
                  <th style={st.th}>العلم</th>
                  <th style={st.th}>الطول × الغاطس</th>
                  <th style={st.th}>الحمولة الكلية</th>
                </tr>
              </thead>
              <tbody>
                {vessels.map((v) => (
                  <tr key={v.id}>
                    <td style={st.td}>{v.imo_number}</td>
                    <td style={st.td}><strong>{v.name}</strong></td>
                    <td style={st.td}>{v.flag_country || '-'}</td>
                    <td style={st.td}>{v.length_meters}م × {v.draft_meters}م</td>
                    <td style={st.td}>{Number(v.gross_tonnage).toLocaleString()} طن</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

const st = {
  tabBar: { display: 'flex', gap: '10px', backgroundColor: '#fff', padding: '12px', borderRadius: '10px' },
  tab: {
    display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '6px',
    border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', cursor: 'pointer', fontSize: '14px', color: '#334155'
  },
  activeTab: {
    display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', borderRadius: '6px',
    border: 'none', backgroundColor: '#0284c7', cursor: 'pointer', fontSize: '14px', color: '#fff', fontWeight: 'bold'
  },
  card: { backgroundColor: '#fff', padding: '20px', borderRadius: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  cardTitle: { margin: '0 0 16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' },
  input: { padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  btnPrimary: {
    backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px',
    padding: '10px 16px', fontWeight: 'bold', cursor: 'pointer'
  },
  btnSuccess: {
    display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#16a34a', color: '#fff',
    border: 'none', borderRadius: '5px', padding: '6px 10px', cursor: 'pointer', fontSize: '12px'
  },
  btnDark: {
    display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: '#334155', color: '#fff',
    border: 'none', borderRadius: '5px', padding: '6px 10px', cursor: 'pointer', fontSize: '12px'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' }
};