import React, { useState, useEffect } from 'react';
import { Truck, Scale, Plus, LogIn, LogOut, ShieldAlert, Printer, FileSpreadsheet } from 'lucide-react';

const GATES_API = '/api/gates';

export default function GatesModule({ token, onDataChanged }) {
  const [subTab, setSubTab] = useState('passes');
  const [templates, setTemplates] = useState([]);
  const [manifests, setManifests] = useState([]);
  const [passes, setPasses] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [passForm, setPassForm] = useState({
    template_id: '',
    manifest_id: '',
    driver_name: '',
    truck_plate: '',
    notes: ''
  });

  const [weightForm, setWeightForm] = useState({
    gate_pass_id: '',
    tare_weight_tons: '',
    gross_weight_tons: ''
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
      const [tplRes, manRes, passRes] = await Promise.all([
        fetch('/api/security/templates', { headers }),
        fetch('/api/billing/billable-manifests', { headers }),
        fetch(`${GATES_API}/passes`, { headers })
      ]);
      const [tplData, manData, passData] = await Promise.all([tplRes.json(), manRes.json(), passRes.json()]);
      const activeTpls = Array.isArray(tplData) ? tplData.filter((t) => t.is_active) : [];
      setTemplates(activeTpls);
      setManifests(Array.isArray(manData) ? manData : []);
      setPasses(Array.isArray(passData) ? passData : []);
      if (activeTpls.length > 0 && !passForm.template_id) {
        setPassForm((prev) => ({ ...prev, template_id: activeTpls[0].id }));
      }
    } catch (err) {
      showMsg('error', 'فشل تحميل بيانات البوابات وميزان القبان');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 6000);
  };

  const handleCreatePass = async (e) => {
    e.preventDefault();
    const res = await fetch(`${GATES_API}/passes`, {
      method: 'POST',
      headers,
      body: JSON.stringify(passForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'تعذر إصدار التصريح');

    showMsg('success', `تم إصدار التصريح رقم ${data.pass_number} بنجاح`);
    setPassForm((prev) => ({ ...prev, manifest_id: '', driver_name: '', truck_plate: '', notes: '' }));
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const handlePassStatus = async (id, passNum, status) => {
    const res = await fetch(`${GATES_API}/passes/${id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    showMsg('success', `تم تحديث حركة التصريح (${passNum})`);
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const handleRecordWeight = async (e) => {
    e.preventDefault();
    const res = await fetch(`${GATES_API}/weighbridge`, {
      method: 'POST',
      headers,
      body: JSON.stringify(weightForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'فشل تسجيل الوزن');

    showMsg('success', `تم تسجيل تذكرة القبان — الوزن الصافي: ${data.net_weight_tons} طن`);
    setWeightForm({ gate_pass_id: '', tare_weight_tons: '', gross_weight_tons: '' });
    loadAll();
  };

  const handleExportPassesExcel = () => {
    if (passes.length === 0) {
      return showMsg('error', 'لا توجد تصاريح بوابة متاحة للتصدير حالياً');
    }

    let totalNetWeight = 0;

    const statusMap = {
      ISSUED: { text: 'صادر', bg: '#fef3c7', color: '#b45309' },
      ENTERED: { text: 'داخل الميناء', bg: '#e0f2fe', color: '#0369a1' },
      COMPLETED: { text: 'مكتمل / غادر', bg: '#dcfce7', color: '#15803d' }
    };

    const rowsHtml = passes.map((p, idx) => {
      const netW = Number(p.net_weight_tons || 0);
      totalNetWeight += netW;
      const stInfo = statusMap[p.status] || { text: p.status, bg: '#f1f5f9', color: '#334155' };
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';

      return `
        <tr style="background-color: ${rowBg};">
          <td style="text-align:center; font-weight:bold;">${p.pass_number}</td>
          <td>${p.template_title || '—'}</td>
          <td style="text-align:center;">${p.bl_number || '—'}</td>
          <td>${p.consignee_name || '—'}</td>
          <td>${p.driver_name}</td>
          <td style="text-align:center; font-weight:bold;">${p.truck_plate}</td>
          <td style="text-align:center; background-color:${stInfo.bg}; color:${stInfo.color}; font-weight:bold;">${stInfo.text}</td>
          <td style="text-align:left; mso-number-format:'\\#\\,\\#\\#0\\.000';">${p.tare_weight_tons ? Number(p.tare_weight_tons) : '—'}</td>
          <td style="text-align:left; mso-number-format:'\\#\\,\\#\\#0\\.000';">${p.gross_weight_tons ? Number(p.gross_weight_tons) : '—'}</td>
          <td style="text-align:left; font-weight:bold; mso-number-format:'\\#\\,\\#\\#0\\.000';">${p.net_weight_tons ? netW : '—'}</td>
          <td style="text-align:center;">${p.created_at ? new Date(p.created_at).toLocaleString('ar-SY') : '—'}</td>
          <td>${p.notes || '—'}</td>
        </tr>
      `;
    }).join('');

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:x="urn:schemas-microsoft-com:office:excel"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>حركة البوابات والقبان</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayRightToLeft/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          body { font-family: Tahoma, Arial, sans-serif; direction: rtl; }
          table { border-collapse: collapse; width: 100%; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 12px; font-size: 12pt; }
          th { background-color: #0f172a; color: #ffffff; font-weight: bold; text-align: center; }
        </style>
      </head>
      <body>
        <table>
          <tr>
            <td colspan="12" style="background-color:#0284c7; color:#ffffff; font-size:16pt; font-weight:bold; text-align:center; padding:14px;">
              منظومة إدارة الميناء البحري (PMS) — سجل تصاريح البوابات وميزان القبان
            </td>
          </tr>
          <tr>
            <td colspan="12" style="background-color:#e0f2fe; color:#0369a1; font-size:11pt; text-align:center;">
              تاريخ استخراج السجل: ${new Date().toLocaleString('ar-SY')} | إجمالي عدد التصاريح: ${passes.length}
            </td>
          </tr>
          <tr>
            <th>رقم التصريح</th>
            <th>نوع التصريح</th>
            <th>رقم البوليصة</th>
            <th>المستورد / الجهة</th>
            <th>اسم السائق</th>
            <th>رقم اللوحة</th>
            <th>الحالة</th>
            <th>الوزن الفارغ (طن)</th>
            <th>الوزن القائم (طن)</th>
            <th>الوزن الصافي (طن)</th>
            <th>تاريخ الإصدار</th>
            <th>ملاحظات</th>
          </tr>
          ${rowsHtml}
          <tr style="background-color:#f1f5f9; font-weight:bold;">
            <td colspan="9" style="text-align:left;">إجمالي الأوزان الصافية المسجلة بالقبان (طن):</td>
            <td style="text-align:left; color:#15803d; mso-number-format:'\\#\\,\\#\\#0\\.000';">${totalNetWeight}</td>
            <td colspan="2"></td>
          </tr>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob(['\uFEFF' + excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.setAttribute('download', `سجل_بوابات_الميناء_${today}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showMsg('success', 'تم تصدير سجل البوابات وميزان القبان المنسّق بنجاح');
  };

  const handlePrintPass = (p) => {
    const statusMap = {
      ISSUED: 'صادر — بانتظار الدخول',
      ENTERED: 'داخل حرم الميناء',
      COMPLETED: 'مكتمل — غادر الميناء'
    };
    const statusText = statusMap[p.status] || p.status;

    const printWin = window.open('', '_blank', 'width=800,height=650');
    if (!printWin) return showMsg('error', 'يرجى السماح بالنوافذ المنبثقة في المتصفح للطباعة');

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>تصريح بوابة - ${p.pass_number}</title>
        <style>
          body { font-family: Tahoma, Arial, sans-serif; padding: 30px; color: #0f172a; }
          .box { border: 2px solid #0f172a; border-radius: 10px; padding: 24px; }
          .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0284c7; padding-bottom: 14px; margin-bottom: 20px; }
          .title { font-size: 20px; font-weight: bold; color: #0284c7; }
          .badge { background: #e0f2fe; color: #0369a1; padding: 6px 14px; border-radius: 6px; font-weight: bold; font-size: 16px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 15px; margin-bottom: 20px; }
          .cell { background: #f8fafc; padding: 12px; border-radius: 6px; border: 1px solid #e2e8f0; }
          .weight-box { background: #f0fdf4; border: 1px solid #86efac; padding: 14px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; }
          .footer { margin-top: 45px; display: flex; justify-content: space-between; font-size: 13px; color: #475569; }
        </style>
      </head>
      <body>
        <div class="box">
          <div class="header">
            <div>
              <div class="title">إدارة الميناء البحري (PMS)</div>
              <div>مديرية الأمن والبوابات — تصريح حركة شاحنة / بضاعة</div>
            </div>
            <div class="badge">${p.pass_number}</div>
          </div>

          <div class="grid">
            <div class="cell"><strong>نوع التصريح:</strong> ${p.template_title || 'تصريح بوابة'}</div>
            <div class="cell"><strong>الحالة التشغيلية:</strong> ${statusText}</div>
            <div class="cell"><strong>اسم السائق:</strong> ${p.driver_name}</div>
            <div class="cell"><strong>رقم لوحة الشاحنة:</strong> ${p.truck_plate}</div>
            <div class="cell"><strong>رقم البوليصة (B/L):</strong> ${p.bl_number || '—'}</div>
            <div class="cell"><strong>المستورد / الجهة:</strong> ${p.consignee_name || '—'}</div>
            <div class="cell"><strong>تاريخ الإصدار:</strong> ${new Date(p.created_at).toLocaleString('ar-SY')}</div>
            <div class="cell"><strong>ملاحظات:</strong> ${p.notes || 'لا يوجد'}</div>
          </div>

          ${p.net_weight_tons ? `
            <div class="weight-box">
              <strong>بيانات تذكرة ميزان القبان المرفقة:</strong><br/>
              الوزن الفارغ: ${p.tare_weight_tons} طن | الوزن القائم: ${p.gross_weight_tons} طن | <strong>الوزن الصافي: ${p.net_weight_tons} طن</strong>
            </div>
          ` : ''}

          <div class="footer">
            <div>توقيع ضابط البوابة: ........................</div>
            <div>توقيع مسؤول ميزان القبان: ........................</div>
            <div>ختم الأمن المرفئي: ........................</div>
          </div>
        </div>

        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {msg.text && (
        <div style={{
          padding: '12px 16px', borderRadius: '8px', fontSize: '14px',
          backgroundColor: msg.type === 'error' ? '#fee2e2' : '#dcfce7',
          color: msg.type === 'error' ? '#b91c1c' : '#15803d',
          display: 'flex', alignItems: 'center', gap: '8px'
        }}>
          {msg.type === 'error' && <ShieldAlert size={18} />}
          <span>{msg.text}</span>
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={() => setSubTab('passes')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'passes' ? '#0284c7' : '#fff', color: subTab === 'passes' ? '#fff' : '#334155' }}
        >
          <Truck size={16} /> تصاريح البوابات ({passes.length})
        </button>
        <button
          onClick={() => setSubTab('weighbridge')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'weighbridge' ? '#0284c7' : '#fff', color: subTab === 'weighbridge' ? '#fff' : '#334155' }}
        >
          <Scale size={16} /> ميزان القبان الإلكتروني
        </button>
      </div>

      {subTab === 'passes' ? (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><Truck size={18} /> إصدار تصريح دخول / خروج بوابة</h4>
            <form onSubmit={handleCreatePass} style={st.row}>
              <select
                style={st.input}
                value={passForm.template_id}
                onChange={(e) => setPassForm({ ...passForm, template_id: e.target.value })}
                required
              >
                <option value="">-- نوع التصريح --</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>{t.title_ar}</option>
                ))}
              </select>

              <select
                style={{ ...st.input, flex: 1, minWidth: '200px' }}
                value={passForm.manifest_id}
                onChange={(e) => setPassForm({ ...passForm, manifest_id: e.target.value })}
              >
                <option value="">-- البوليصة المرتبطة (اختياري للزوار) --</option>
                {manifests.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.bl_number} — {m.consignee_name} ({m.customs_status === 'CLEARED' ? 'مفرج جمركياً' : m.customs_status})
                  </option>
                ))}
              </select>

              <input
                style={st.input}
                placeholder="اسم السائق"
                value={passForm.driver_name}
                onChange={(e) => setPassForm({ ...passForm, driver_name: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="رقم لوحة الشاحنة"
                value={passForm.truck_plate}
                onChange={(e) => setPassForm({ ...passForm, truck_plate: e.target.value })}
                required
              />
              <input
                style={st.input}
                placeholder="ملاحظات (اختياري)"
                value={passForm.notes}
                onChange={(e) => setPassForm({ ...passForm, notes: e.target.value })}
              />
              <button type="submit" style={st.btn}><Plus size={15} /> إصدار التصريح</button>
            </form>
          </div>

          <div style={st.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <h4 style={{ margin: 0, color: '#0f172a' }}>سجل تصاريح البوابات ({passes.length})</h4>
              <button
                type="button"
                onClick={handleExportPassesExcel}
                style={{ ...st.btn, backgroundColor: '#15803d' }}
              >
                <FileSpreadsheet size={16} /> تصدير Excel المنسّق
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={st.table}>
                <thead>
                  <tr>
                    <th style={st.th}>رقم التصريح</th>
                    <th style={st.th}>النوع</th>
                    <th style={st.th}>البوليصة</th>
                    <th style={st.th}>السائق واللوحة</th>
                    <th style={st.th}>الحالة</th>
                    <th style={st.th}>الحركة والطباعة</th>
                  </tr>
                </thead>
                <tbody>
                  {passes.length === 0 ? (
                    <tr><td colSpan="6" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>لا توجد تصاريح بوابة مسجلة بعد.</td></tr>
                  ) : (
                    passes.map((p) => (
                      <tr key={p.id}>
                        <td style={st.td}><strong>{p.pass_number}</strong></td>
                        <td style={st.td}>{p.template_title}</td>
                        <td style={st.td}>{p.bl_number || '—'}</td>
                        <td style={st.td}>{p.driver_name} ({p.truck_plate})</td>
                        <td style={st.td}>
                          {p.status === 'ISSUED' && <span style={{ ...st.badge, backgroundColor: '#fef3c7', color: '#b45309' }}>صادر</span>}
                          {p.status === 'ENTERED' && <span style={{ ...st.badge, backgroundColor: '#e0f2fe', color: '#0369a1' }}>داخل الميناء</span>}
                          {p.status === 'COMPLETED' && <span style={{ ...st.badge, backgroundColor: '#dcfce7', color: '#15803d' }}>مكتمل / غادر</span>}
                        </td>
                        <td style={st.td}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              onClick={() => handlePrintPass(p)}
                              style={{ ...st.actBtn, backgroundColor: '#e0f2fe', color: '#0369a1' }}
                            >
                              <Printer size={13} /> طباعة
                            </button>
                            {p.status === 'ISSUED' && (
                              <button
                                onClick={() => handlePassStatus(p.id, p.pass_number, 'ENTERED')}
                                style={{ ...st.actBtn, backgroundColor: '#dbeafe', color: '#1d4ed8' }}
                              >
                                <LogIn size={13} /> تسجيل دخول
                              </button>
                            )}
                            {p.status === 'ENTERED' && (
                              <button
                                onClick={() => handlePassStatus(p.id, p.pass_number, 'COMPLETED')}
                                style={{ ...st.actBtn, backgroundColor: '#dcfce7', color: '#15803d' }}
                              >
                                <LogOut size={13} /> تسجيل خروج
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div style={st.card}>
          <h4 style={st.cardTitle}><Scale size={18} /> تسجيل تذكرة ميزان القبان</h4>
          <form onSubmit={handleRecordWeight} style={st.row}>
            <select
              style={{ ...st.input, flex: 2 }}
              value={weightForm.gate_pass_id}
              onChange={(e) => setWeightForm({ ...weightForm, gate_pass_id: e.target.value })}
              required
            >
              <option value="">-- اختر تصريح الشاحنة --</option>
              {passes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.pass_number} — {p.driver_name} ({p.truck_plate})
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.001"
              style={st.input}
              placeholder="الوزن الفارغ (طن)"
              value={weightForm.tare_weight_tons}
              onChange={(e) => setWeightForm({ ...weightForm, tare_weight_tons: e.target.value })}
              required
            />
            <input
              type="number"
              step="0.001"
              style={st.input}
              placeholder="الوزن القائم (طن)"
              value={weightForm.gross_weight_tons}
              onChange={(e) => setWeightForm({ ...weightForm, gross_weight_tons: e.target.value })}
              required
            />
            <button type="submit" style={st.btn}>اعتماد الوزن الصافي</button>
          </form>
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