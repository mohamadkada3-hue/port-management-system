import React, { useState, useEffect } from 'react';
import { Container, Warehouse, Layers, PlusCircle } from 'lucide-react';

const YARD_API = '/api/yard';
const MARINE_API = '/api/marine';

export default function YardModule({ token, onDataChanged }) {
  const [subTab, setSubTab] = useState('containers');
  const [zones, setZones] = useState([]);
  const [containers, setContainers] = useState([]);
  const [bulkCargos, setBulkCargos] = useState([]);
  const [voyages, setVoyages] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [zoneForm, setZoneForm] = useState({
    code: '',
    name_ar: '',
    zone_type: 'CONTAINER_YARD',
    total_area_sqm: ''
  });

  const [contForm, setContForm] = useState({
    container_number: '',
    size_type: '40HC',
    voyage_id: '',
    zone_id: '',
    grid_location: '',
    weight_tons: '',
    bl_number: '',
    consignee_name: ''
  });

  const [bulkForm, setBulkForm] = useState({
    bl_number: '',
    consignee_name: '',
    description_ar: '',
    voyage_id: '',
    zone_id: '',
    initial_weight_tons: '',
    occupied_area_sqm: ''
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
      const [zRes, cRes, bRes, vRes] = await Promise.all([
        fetch(`${YARD_API}/zones`, { headers }),
        fetch(`${YARD_API}/containers`, { headers }),
        fetch(`${YARD_API}/bulk`, { headers }),
        fetch(`${MARINE_API}/voyages`, { headers }),
      ]);

      const zData = await zRes.json();
      const cData = await cRes.json();
      const bData = await bRes.json();
      const vData = await vRes.json();

      setZones(Array.isArray(zData) ? zData : []);
      setContainers(Array.isArray(cData) ? cData : []);
      setBulkCargos(Array.isArray(bData) ? bData : []);
      setVoyages(Array.isArray(vData) ? vData : []);

      if (!zRes.ok) {
        showMsg('error', zData.error || zData.message);
      }
    } catch (err) {
      showMsg('error', 'فشل الاتصال بخادم الساحات والمستودعات');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleCreateZone = async (e) => {
    e.preventDefault();
    const res = await fetch(`${YARD_API}/zones`, {
      method: 'POST',
      headers,
      body: JSON.stringify(zoneForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setZoneForm({ code: '', name_ar: '', zone_type: 'CONTAINER_YARD', total_area_sqm: '' });
    showMsg('success', 'تم تعريف منطقة التخزين بنجاح');
    loadAll();
  };

  const handleCreateContainer = async (e) => {
    e.preventDefault();
    const res = await fetch(`${YARD_API}/containers`, {
      method: 'POST',
      headers,
      body: JSON.stringify(contForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setContForm({ ...contForm, container_number: '', grid_location: '', weight_tons: '' });
    showMsg('success', 'تم تفريغ الحاوية وتسكينها في الموقع الشبكي بنجاح');
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const handleCreateBulk = async (e) => {
    e.preventDefault();
    const res = await fetch(`${YARD_API}/bulk`, {
      method: 'POST',
      headers,
      body: JSON.stringify(bulkForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);
    setBulkForm({
      bl_number: '', consignee_name: '', description_ar: '',
      voyage_id: '', zone_id: '', initial_weight_tons: '', occupied_area_sqm: ''
    });
    showMsg('success', 'تم تسجيل تفريغ البضاعة السائبة وإضافتها للرصيد');
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const activeVoyages = voyages.filter((v) => v.status === 'BERTHED' || v.status === 'SCHEDULED');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div style={st.tabBar}>
        <button onClick={() => setSubTab('containers')} style={subTab === 'containers' ? st.activeTab : st.tab}>
          <Container size={18} /> ساحة الحاويات والتسكين الشبكي ({containers.length})
        </button>
        <button onClick={() => setSubTab('bulk')} style={subTab === 'bulk' ? st.activeTab : st.tab}>
          <Layers size={18} /> البضائع العامة والسائبة ({bulkCargos.length})
        </button>
        <button onClick={() => setSubTab('zones')} style={subTab === 'zones' ? st.activeTab : st.tab}>
          <Warehouse size={18} /> الساحات والمستودعات ({zones.length})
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

      {subTab === 'containers' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><PlusCircle size={18} /> تفريغ وتسكين حاوية جديدة</h4>
            <form onSubmit={handleCreateContainer} style={st.formGrid}>
              <input
                style={st.input}
                placeholder="رقم الحاوية (مثال: MSCU1234567)"
                value={contForm.container_number}
                onChange={(e) => setContForm({ ...contForm, container_number: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="رقم بوليصة الشحن (B/L)"
                value={contForm.bl_number}
                onChange={(e) => setContForm({ ...contForm, bl_number: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="اسم المستورد / التاجر"
                value={contForm.consignee_name}
                onChange={(e) => setContForm({ ...contForm, consignee_name: e.target.value })}
                required
              />
              <select
                style={st.input}
                value={contForm.size_type}
                onChange={(e) => setContForm({ ...contForm, size_type: e.target.value })}
              >
                <option value="20FT">20 قدم قياسية (20FT)</option>
                <option value="40FT">40 قدم قياسية (40FT)</option>
                <option value="40HC">40 قدم مرتفعة (40HC)</option>
                <option value="REEFER">حاوية مبردة (REEFER)</option>
              </select>
              <select
                style={st.input}
                value={contForm.voyage_id}
                onChange={(e) => setContForm({ ...contForm, voyage_id: e.target.value })}
                required
              >
                <option value="">-- الرحلة البحرية الواردة --</option>
                {activeVoyages.map((v) => (
                  <option key={v.id} value={v.id}>{v.voyage_number} - {v.vessel_name}</option>
                ))}
              </select>
              <select
                style={st.input}
                value={contForm.zone_id}
                onChange={(e) => setContForm({ ...contForm, zone_id: e.target.value })}
                required
              >
                <option value="">-- اختر ساحة الحاويات --</option>
                {zones.filter((z) => z.zone_type === 'CONTAINER_YARD').map((z) => (
                  <option key={z.id} value={z.id}>{z.code} - {z.name_ar}</option>
                ))}
              </select>
              <input
                style={st.input}
                placeholder="الإحداثي الشبكي (مثال: A-01-03-1)"
                value={contForm.grid_location}
                onChange={(e) => setContForm({ ...contForm, grid_location: e.target.value })}
                required
              />
              <input
                style={st.input}
                type="number"
                step="0.1"
                placeholder="الوزن القائم (طن)"
                value={contForm.weight_tons}
                onChange={(e) => setContForm({ ...contForm, weight_tons: e.target.value })}
                required
              />
              <button type="submit" style={st.btnPrimary}>تأكيد التفريغ والتسكين</button>
            </form>
          </div>

          <div style={st.card}>
            <h4 style={st.cardTitle}>سجل الحاويات في الساحات</h4>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>رقم الحاوية</th>
                  <th style={st.th}>البوليصة والمستورد</th>
                  <th style={st.th}>القياس</th>
                  <th style={st.th}>الساحة والموقع الشبكي</th>
                  <th style={st.th}>الوزن</th>
                  <th style={st.th}>الوضع الجمركي</th>
                </tr>
              </thead>
              <tbody>
                {containers.map((c) => (
                  <tr key={c.id}>
                    <td style={st.td}><strong>{c.container_number}</strong></td>
                    <td style={st.td}>{c.bl_number} <span style={{ color: '#64748b', fontSize: '12px' }}>({c.consignee_name})</span></td>
                    <td style={st.td}>{c.size_type}</td>
                    <td style={st.td}>{c.zone_code} / <strong>{c.grid_location}</strong></td>
                    <td style={st.td}>{c.weight_tons} طن</td>
                    <td style={st.td}>
                      <span style={{
                        ...st.badge,
                        backgroundColor: c.customs_status === 'CLEARED' ? '#dcfce7' : '#fef3c7',
                        color: c.customs_status === 'CLEARED' ? '#15803d' : '#b45309',
                      }}>
                        {c.customs_status === 'CLEARED' ? 'مفرج جمركياً' : 'بانتظار الجمارك'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subTab === 'bulk' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><PlusCircle size={18} /> تسجيل بضاعة عامة أو سائبة (بالطن / م²)</h4>
            <form onSubmit={handleCreateBulk} style={st.formGrid}>
              <input
                style={st.input}
                placeholder="رقم بوليصة الشحن (B/L)"
                value={bulkForm.bl_number}
                onChange={(e) => setBulkForm({ ...bulkForm, bl_number: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="اسم المستورد / التاجر"
                value={bulkForm.consignee_name}
                onChange={(e) => setBulkForm({ ...bulkForm, consignee_name: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="وصف البضاعة (مثال: قمح صلب / لفائف حديد)"
                value={bulkForm.description_ar}
                onChange={(e) => setBulkForm({ ...bulkForm, description_ar: e.target.value })}
                required
              />
              <select
                style={st.input}
                value={bulkForm.voyage_id}
                onChange={(e) => setBulkForm({ ...bulkForm, voyage_id: e.target.value })}
                required
              >
                <option value="">-- الرحلة البحرية الواردة --</option>
                {activeVoyages.map((v) => (
                  <option key={v.id} value={v.id}>{v.voyage_number} - {v.vessel_name}</option>
                ))}
              </select>
              <select
                style={st.input}
                value={bulkForm.zone_id}
                onChange={(e) => setBulkForm({ ...bulkForm, zone_id: e.target.value })}
                required
              >
                <option value="">-- المستودع / الصومعة --</option>
                {zones.filter((z) => z.zone_type !== 'CONTAINER_YARD').map((z) => (
                  <option key={z.id} value={z.id}>{z.code} - {z.name_ar}</option>
                ))}
              </select>
              <input
                style={st.input}
                type="number"
                step="0.1"
                placeholder="الوزن الكلي المفرّغ (طن)"
                value={bulkForm.initial_weight_tons}
                onChange={(e) => setBulkForm({ ...bulkForm, initial_weight_tons: e.target.value })}
                required
              />
              <input
                style={st.input}
                type="number"
                step="0.1"
                placeholder="المساحة المشغولة (متر مربع)"
                value={bulkForm.occupied_area_sqm}
                onChange={(e) => setBulkForm({ ...bulkForm, occupied_area_sqm: e.target.value })}
                required
              />
              <button type="submit" style={st.btnPrimary}>إضافة لرصيد المستودع</button>
            </form>
          </div>

          <div style={st.card}>
            <h4 style={st.cardTitle}>رصيد البضائع السائبة والعامة في المستودعات</h4>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>البوليصة والمستورد</th>
                  <th style={st.th}>وصف البضاعة</th>
                  <th style={st.th}>المستودع</th>
                  <th style={st.th}>الوزن الأصلي</th>
                  <th style={st.th}>الرصيد المتبقي</th>
                  <th style={st.th}>المساحة (م²)</th>
                  <th style={st.th}>الوضع الجمركي</th>
                </tr>
              </thead>
              <tbody>
                {bulkCargos.map((b) => (
                  <tr key={b.id}>
                    <td style={st.td}><strong>{b.bl_number}</strong> <span style={{ color: '#64748b', fontSize: '12px' }}>({b.consignee_name})</span></td>
                    <td style={st.td}>{b.description_ar}</td>
                    <td style={st.td}>{b.zone_name}</td>
                    <td style={st.td}>{Number(b.initial_weight_tons).toLocaleString()} طن</td>
                    <td style={st.td}><strong>{Number(b.remaining_weight_tons).toLocaleString()} طن</strong></td>
                    <td style={st.td}>{b.occupied_area_sqm} م²</td>
                    <td style={st.td}>
                      <span style={{
                        ...st.badge,
                        backgroundColor: b.customs_status === 'CLEARED' ? '#dcfce7' : '#fef3c7',
                        color: b.customs_status === 'CLEARED' ? '#15803d' : '#b45309',
                      }}>
                        {b.customs_status === 'CLEARED' ? 'مفرج جمركياً' : 'قيد التخليص'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subTab === 'zones' && (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}>إضافة ساحة حاويات أو مستودع أو صومعة</h4>
            <form onSubmit={handleCreateZone} style={st.formGrid}>
              <input
                style={st.input}
                placeholder="رمز المنطقة (مثال: CY-01 أو WH-01)"
                value={zoneForm.code}
                onChange={(e) => setZoneForm({ ...zoneForm, code: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="اسم الساحة أو المستودع بالعربية"
                value={zoneForm.name_ar}
                onChange={(e) => setZoneForm({ ...zoneForm, name_ar: e.target.value })}
                required
              />
              <select
                style={st.input}
                value={zoneForm.zone_type}
                onChange={(e) => setZoneForm({ ...zoneForm, zone_type: e.target.value })}
              >
                <option value="CONTAINER_YARD">ساحة حاويات (Container Yard)</option>
                <option value="WAREHOUSE">مستودع بضائع عامة (Warehouse)</option>
                <option value="SILO">صومعة حبوب (Silo)</option>
              </select>
              <input
                style={st.input}
                type="number"
                step="0.1"
                placeholder="المساحة الكلية (متر مربع)"
                value={zoneForm.total_area_sqm}
                onChange={(e) => setZoneForm({ ...zoneForm, total_area_sqm: e.target.value })}
                required
              />
              <button type="submit" style={st.btnPrimary}>حفظ المنطقة</button>
            </form>
          </div>

          <div style={st.card}>
            <table style={st.table}>
              <thead>
                <tr>
                  <th style={st.th}>الرمز</th>
                  <th style={st.th}>الاسم</th>
                  <th style={st.th}>النوع</th>
                  <th style={st.th}>الإشغال الحالي</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td style={st.td}><strong>{z.code}</strong></td>
                    <td style={st.td}>{z.name_ar}</td>
                    <td style={st.td}>
                      {z.zone_type === 'CONTAINER_YARD' ? 'ساحة حاويات' : z.zone_type === 'WAREHOUSE' ? 'مستودع' : 'صومعة'}
                    </td>
                    <td style={st.td}>
                      {z.zone_type === 'CONTAINER_YARD'
                        ? `${z.current_containers} حاوية مخزنة (المساحة: ${z.total_area_sqm} م²)`
                        : `${z.current_sqm} م² مشغولة من أصل ${z.total_area_sqm} م²`}
                    </td>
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
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', alignItems: 'center' },
  input: { padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  btnPrimary: {
    backgroundColor: '#0284c7', color: '#fff', border: 'none', borderRadius: '6px',
    padding: '10px 16px', fontWeight: 'bold', cursor: 'pointer'
  },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' }
};