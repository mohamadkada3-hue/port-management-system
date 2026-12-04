import React, { useState, useEffect } from 'react';
import { Receipt, Plus, CheckCircle, XCircle, Tag, FileText, Printer, FileSpreadsheet } from 'lucide-react';

const BILLING_API = '/api/billing';

const formatMoney = (amount, currency) => {
  const num = Number(amount || 0).toLocaleString();
  return currency === 'SYP' ? `${num} ل.س` : `${num} $`;
};

export default function BillingModule({ token, onDataChanged }) {
  const [subTab, setSubTab] = useState('invoices');
  const [tariffs, setTariffs] = useState([]);
  const [manifests, setManifests] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });

  const [selectedManifestId, setSelectedManifestId] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [taxRate, setTaxRate] = useState(0);
  const [items, setItems] = useState([
    { description_ar: 'رسوم خدمات وتفريغ مرفئية', quantity: 1, unit_price: 250 }
  ]);

  const [tariffForm, setTariffForm] = useState({
    service_code: '',
    description_ar: '',
    unit_type: 'UNIT',
    rate_amount: '',
    currency: 'USD',
    free_grace_days: 5,
    overdue_multiplier: 1.5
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
      const [tRes, mRes, iRes] = await Promise.all([
        fetch(`${BILLING_API}/tariffs`, { headers }),
        fetch(`${BILLING_API}/billable-manifests`, { headers }),
        fetch(`${BILLING_API}/invoices`, { headers })
      ]);
      const [tData, mData, iData] = await Promise.all([tRes.json(), mRes.json(), iRes.json()]);
      setTariffs(Array.isArray(tData) ? tData : []);
      setManifests(Array.isArray(mData) ? mData : []);
      setInvoices(Array.isArray(iData) ? iData : []);
    } catch (err) {
      showMsg('error', 'فشل تحميل بيانات الفوترة');
    }
  };

  const showMsg = (type, text) => {
    setMsg({ type, text });
    setTimeout(() => setMsg({ type: '', text: '' }), 5000);
  };

  const handleSelectManifest = (id) => {
    setSelectedManifestId(id);
    const m = manifests.find((x) => x.id === id);
    if (!m) return;

    const autoItems = [];
    if (m.cargo_category === 'CONTAINER') {
      const count = m.containers_count || 1;
      autoItems.push({
        description_ar: `مناولة وتخزين حاويات (${count} حاوية × ${m.storage_days} يوم)`,
        quantity: count * m.storage_days,
        unit_price: 50
      });
    } else {
      const tons = parseFloat(m.bulk_weight_tons) || 1;
      autoItems.push({
        description_ar: `تخزين بضائع سائبة (${tons} طن × ${m.storage_days} يوم)`,
        quantity: Number((tons * m.storage_days).toFixed(2)),
        unit_price: 5
      });
    }
    setItems(autoItems);
  };

  const addTariffItemToInvoice = (tariffId) => {
    const t = tariffs.find((x) => String(x.id) === String(tariffId));
    if (!t) return;
    if (t.currency) setCurrency(t.currency);
    setItems([...items, { description_ar: t.description_ar, quantity: 1, unit_price: parseFloat(t.rate_amount) }]);
  };

  const updateItem = (idx, field, val) => {
    const copy = [...items];
    copy[idx][field] = val;
    setItems(copy);
  };

  const removeItem = (idx) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  const subtotal = items.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price) || 0), 0);
  const taxAmount = (subtotal * (parseFloat(taxRate) || 0)) / 100;
  const grandTotal = subtotal + taxAmount;
  const currSymbol = currency === 'SYP' ? 'ل.س' : '$';

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    const res = await fetch(`${BILLING_API}/invoices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ manifest_id: selectedManifestId, tax_rate: taxRate, currency, items })
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message || 'فشل إصدار الفاتورة');

    showMsg('success', `تم إصدار الفاتورة رقم ${data.invoice_number} (${formatMoney(data.total_amount, data.currency)}) بنجاح`);
    setSelectedManifestId('');
    setItems([{ description_ar: 'رسوم خدمات وتفريغ مرفئية', quantity: 1, unit_price: 250 }]);
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const handleInvoiceStatus = async (id, invNum, payment_status) => {
    const res = await fetch(`${BILLING_API}/invoices/${id}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ payment_status })
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    showMsg('success', payment_status === 'PAID' ? `تم تحصيل الفاتورة (${invNum}) بنجاح` : `تم إلغاء الفاتورة (${invNum})`);
    loadAll();
    if (onDataChanged) onDataChanged();
  };

  const handleAddTariff = async (e) => {
    e.preventDefault();
    const res = await fetch(`${BILLING_API}/tariffs`, {
      method: 'POST',
      headers,
      body: JSON.stringify(tariffForm)
    });
    const data = await res.json();
    if (!res.ok) return showMsg('error', data.message);

    showMsg('success', `تمت إضافة بند التعرفة (${data.description_ar})`);
    setTariffForm({ service_code: '', description_ar: '', unit_type: 'UNIT', rate_amount: '', currency: 'USD', free_grace_days: 5, overdue_multiplier: 1.5 });
    loadAll();
  };

  const handleExportInvoicesExcel = () => {
    if (invoices.length === 0) {
      return showMsg('error', 'لا توجد فواتير متاحة للتصدير حالياً');
    }

    let totalUsd = 0;
    let totalSyp = 0;

    const rowsHtml = invoices.map((inv, idx) => {
      const invCurr = inv.currency || 'USD';
      const amountNum = Number(inv.total_amount || 0);
      if (invCurr === 'SYP') totalSyp += amountNum;
      else totalUsd += amountNum;

      const statusAr = inv.payment_status === 'PAID' ? 'مدفوعة' : inv.payment_status === 'CANCELLED' ? 'ملغاة' : 'غير مدفوعة';
      const statusBg = inv.payment_status === 'PAID' ? '#dcfce7' : inv.payment_status === 'CANCELLED' ? '#fee2e2' : '#fef3c7';
      const statusColor = inv.payment_status === 'PAID' ? '#15803d' : inv.payment_status === 'CANCELLED' ? '#b91c1c' : '#b45309';
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';

      return `
        <tr style="background-color: ${rowBg};">
          <td style="text-align:center; font-weight:bold;">${inv.invoice_number}</td>
          <td style="text-align:center;">${inv.bl_number || '—'}</td>
          <td>${inv.consignee_name || '—'}</td>
          <td style="text-align:left; mso-number-format:'\\#\\,\\#\\#0\\.00';">${Number(inv.subtotal || 0)}</td>
          <td style="text-align:left; mso-number-format:'\\#\\,\\#\\#0\\.00';">${Number(inv.tax_amount || 0)}</td>
          <td style="text-align:left; font-weight:bold; mso-number-format:'\\#\\,\\#\\#0\\.00';">${amountNum}</td>
          <td style="text-align:center; font-weight:bold;">${invCurr === 'SYP' ? 'ليرة سورية (SYP)' : 'دولار أمريكي (USD)'}</td>
          <td style="text-align:center; background-color:${statusBg}; color:${statusColor}; font-weight:bold;">${statusAr}</td>
          <td style="text-align:center;">${inv.created_at ? new Date(inv.created_at).toLocaleDateString('ar-SY') : '—'}</td>
          <td style="text-align:center;">${inv.paid_at ? new Date(inv.paid_at).toLocaleDateString('ar-SY') : '—'}</td>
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
                <x:Name>سجل الفواتير</x:Name>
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
            <td colspan="10" style="background-color:#0284c7; color:#ffffff; font-size:16pt; font-weight:bold; text-align:center; padding:14px;">
              منظومة إدارة الميناء البحري (PMS) — التقرير المحاسبي للفواتير الصادرة
            </td>
          </tr>
          <tr>
            <td colspan="10" style="background-color:#e0f2fe; color:#0369a1; font-size:11pt; text-align:center;">
              تاريخ استخراج التقرير: ${new Date().toLocaleString('ar-SY')} | إجمالي عدد الفواتير: ${invoices.length}
            </td>
          </tr>
          <tr>
            <th>رقم الفاتورة</th>
            <th>رقم البوليصة</th>
            <th>التاجر / المستورد</th>
            <th>المبلغ الصافي</th>
            <th>الضريبة</th>
            <th>الإجمالي المستحق</th>
            <th>العملة</th>
            <th>حالة الدفع</th>
            <th>تاريخ الإصدار</th>
            <th>تاريخ التحصيل</th>
          </tr>
          ${rowsHtml}
          <tr style="background-color:#f1f5f9; font-weight:bold;">
            <td colspan="5" style="text-align:left;">مجموع الفواتير بالدولار الأمريكي (USD):</td>
            <td style="text-align:left; color:#15803d; mso-number-format:'\\#\\,\\#\\#0\\.00';">${totalUsd}</td>
            <td style="text-align:center;">USD ($)</td>
            <td colspan="3"></td>
          </tr>
          <tr style="background-color:#f1f5f9; font-weight:bold;">
            <td colspan="5" style="text-align:left;">مجموع الفواتير بالليرة السورية (SYP):</td>
            <td style="text-align:left; color:#0369a1; mso-number-format:'\\#\\,\\#\\#0';">${totalSyp}</td>
            <td style="text-align:center;">SYP (ل.س)</td>
            <td colspan="3"></td>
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
    link.setAttribute('download', `تقرير_فواتير_الميناء_${today}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showMsg('success', 'تم تصدير ملف Excel المنسّق بنجاح');
  };

  const handlePrintInvoice = (inv) => {
    const invCurr = inv.currency || 'USD';
    const currLabel = invCurr === 'SYP' ? 'ليرة سورية (SYP)' : 'دولار أمريكي (USD)';
    const statusText = inv.payment_status === 'PAID' ? 'مدفوعة / مسددة' : inv.payment_status === 'CANCELLED' ? 'ملغاة' : 'غير مدفوعة';
    const invItems = Array.isArray(inv.items) ? inv.items : [];

    const rowsHtml = invItems.map((it, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${it.description_ar}</td>
        <td>${Number(it.quantity).toLocaleString()}</td>
        <td>${formatMoney(it.unit_price, invCurr)}</td>
        <td><strong>${formatMoney(it.total_price, invCurr)}</strong></td>
      </tr>
    `).join('');

    const printWin = window.open('', '_blank', 'width=850,height=700');
    if (!printWin) return showMsg('error', 'يرجى السماح بالنوافذ المنبثقة في المتصفح للطباعة');

    printWin.document.write(`
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8" />
        <title>فاتورة مرفئية - ${inv.invoice_number}</title>
        <style>
          body { font-family: Tahoma, Arial, sans-serif; padding: 30px; color: #0f172a; }
          .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0284c7; padding-bottom: 15px; margin-bottom: 20px; }
          .title { font-size: 20px; font-weight: bold; color: #0284c7; }
          .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px; font-size: 14px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px; }
          th, td { border: 1px solid #cbd5e1; padding: 10px; text-align: right; }
          th { background: #f1f5f9; }
          .totals { width: 320px; margin-right: auto; font-size: 15px; }
          .totals div { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
          .grand { font-size: 18px; font-weight: bold; color: #0284c7; border-top: 2px solid #0f172a; padding-top: 10px; }
          .footer { margin-top: 50px; display: flex; justify-content: space-between; font-size: 13px; color: #475569; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="title">إدارة الميناء البحري (PMS)</div>
            <div>الدائرة المالية — إيصال رسوم وخدمات مرفئية</div>
          </div>
          <div style="text-align: left;">
            <div><strong>رقم الفاتورة:</strong> ${inv.invoice_number}</div>
            <div><strong>تاريخ الإصدار:</strong> ${new Date(inv.created_at).toLocaleDateString('ar-SY')}</div>
          </div>
        </div>

        <div class="meta">
          <div><strong>اسم المستورد / التاجر:</strong> ${inv.consignee_name}</div>
          <div><strong>رقم بوليصة الشحن (B/L):</strong> ${inv.bl_number}</div>
          <div><strong>عملة الفاتورة:</strong> ${currLabel}</div>
          <div><strong>حالة السداد:</strong> ${statusText}</div>
          ${inv.paid_at ? `<div><strong>تاريخ التحصيل:</strong> ${new Date(inv.paid_at).toLocaleString('ar-SY')}</div>` : ''}
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 40px;">#</th>
              <th>وصف الخدمة / الرسم</th>
              <th style="width: 90px;">الكمية</th>
              <th style="width: 130px;">سعر الوحدة</th>
              <th style="width: 140px;">الإجمالي</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="5">لا توجد بنود تفصيلية</td></tr>'}
          </tbody>
        </table>

        <div class="totals">
          <div><span>المجموع الصافي:</span><span>${formatMoney(inv.subtotal, invCurr)}</span></div>
          <div><span>الضريبة المضافة:</span><span>${formatMoney(inv.tax_amount, invCurr)}</span></div>
          <div class="grand"><span>الإجمالي المستحق:</span><span>${formatMoney(inv.total_amount, invCurr)}</span></div>
        </div>

        <div class="footer">
          <div>توقيع المحاسب المختص: ........................</div>
          <div>ختم الدائرة المالية في الميناء: ........................</div>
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
        }}>
          {msg.text}
        </div>
      )}

      <div style={{ display: 'flex', gap: '10px' }}>
        <button
          onClick={() => setSubTab('invoices')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'invoices' ? '#0284c7' : '#fff', color: subTab === 'invoices' ? '#fff' : '#334155' }}
        >
          <Receipt size={16} /> إصدار وتحصيل الفواتير ({invoices.length})
        </button>
        <button
          onClick={() => setSubTab('tariffs')}
          style={{ ...st.tabBtn, backgroundColor: subTab === 'tariffs' ? '#0284c7' : '#fff', color: subTab === 'tariffs' ? '#fff' : '#334155' }}
        >
          <Tag size={16} /> لائحة التعرفة والرسوم ({tariffs.length})
        </button>
      </div>

      {subTab === 'invoices' ? (
        <>
          <div style={st.card}>
            <h4 style={st.cardTitle}><FileText size={18} /> إصدار فاتورة مالية لبوليصة</h4>
            <form onSubmit={handleCreateInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={st.row}>
                <div style={{ flex: 2, minWidth: '240px' }}>
                  <label style={st.lbl}>اختر البوليصة (B/L)</label>
                  <select
                    style={{ ...st.input, width: '100%' }}
                    value={selectedManifestId}
                    onChange={(e) => handleSelectManifest(e.target.value)}
                    required
                  >
                    <option value="">-- اختر بوليصة الشحن --</option>
                    {manifests.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.bl_number} — {m.consignee_name} ({m.customs_status === 'CLEARED' ? 'مفرج جمركياً' : m.customs_status})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ minWidth: '170px' }}>
                  <label style={st.lbl}>عملة الفاتورة</label>
                  <select
                    style={{ ...st.input, width: '100%', fontWeight: 'bold' }}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    <option value="USD">دولار أمريكي ($ USD)</option>
                    <option value="SYP">ليرة سورية (ل.س SYP)</option>
                  </select>
                </div>

                {tariffs.length > 0 && (
                  <div style={{ flex: 1, minWidth: '200px' }}>
                    <label style={st.lbl}>إدراج بند من لائحة التعرفة</label>
                    <select
                      style={{ ...st.input, width: '100%' }}
                      value=""
                      onChange={(e) => addTariffItemToInvoice(e.target.value)}
                    >
                      <option value="">+ اختر بند تعرفة...</option>
                      {tariffs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.description_ar} ({formatMoney(t.rate_amount, t.currency)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div style={{ width: '120px' }}>
                  <label style={st.lbl}>نسبة الضريبة (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    style={{ ...st.input, width: '100%', boxSizing: 'border-box' }}
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {items.map((it, idx) => (
                  <div key={idx} style={st.row}>
                    <input
                      style={{ ...st.input, flex: 3 }}
                      placeholder="وصف الخدمة / الرسم"
                      value={it.description_ar}
                      onChange={(e) => updateItem(idx, 'description_ar', e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      step="0.001"
                      style={{ ...st.input, flex: 1 }}
                      placeholder="الكمية"
                      value={it.quantity}
                      onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      step="0.01"
                      style={{ ...st.input, flex: 1 }}
                      placeholder={`سعر الوحدة (${currSymbol})`}
                      value={it.unit_price}
                      onChange={(e) => updateItem(idx, 'unit_price', e.target.value)}
                      required
                    />
                    <div style={{ minWidth: '120px', fontWeight: 'bold', color: '#0f172a', textAlign: 'left' }}>
                      {((parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price) || 0)).toLocaleString()} {currSymbol}
                    </div>
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(idx)} style={st.delBtn}>حذف</button>
                    )}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
                <button
                  type="button"
                  onClick={() => setItems([...items, { description_ar: '', quantity: 1, unit_price: 0 }])}
                  style={st.secBtn}
                >
                  <Plus size={15} /> إضافة سطر بند
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                  <div style={{ fontSize: '14px', color: '#475569' }}>
                    الصافي: <strong>{subtotal.toLocaleString()} {currSymbol}</strong> | الضريبة: <strong>{taxAmount.toLocaleString()} {currSymbol}</strong> | الإجمالي: <strong style={{ color: '#0284c7', fontSize: '17px' }}>{grandTotal.toLocaleString()} {currSymbol}</strong>
                  </div>
                  <button type="submit" style={st.btn}>اعتماد وإصدار الفاتورة</button>
                </div>
              </div>
            </form>
          </div>

          <div style={st.card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <h4 style={{ margin: 0, color: '#0f172a' }}>سجل الفواتير الصادرة ({invoices.length})</h4>
              <button
                type="button"
                onClick={handleExportInvoicesExcel}
                style={{ ...st.btn, backgroundColor: '#15803d' }}
              >
                <FileSpreadsheet size={16} /> تصدير Excel المنسّق
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={st.table}>
                <thead>
                  <tr>
                    <th style={st.th}>رقم الفاتورة</th>
                    <th style={st.th}>رقم البوليصة</th>
                    <th style={st.th}>التاجر / المستورد</th>
                    <th style={st.th}>الإجمالي المستحق</th>
                    <th style={st.th}>العملة</th>
                    <th style={st.th}>حالة الدفع</th>
                    <th style={st.th}>الإجراء والطباعة</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length === 0 ? (
                    <tr><td colSpan="7" style={{ ...st.td, textAlign: 'center', color: '#64748b' }}>لا توجد فواتير صادرة بعد.</td></tr>
                  ) : (
                    invoices.map((inv) => {
                      const invCurr = inv.currency || 'USD';
                      return (
                        <tr key={inv.id}>
                          <td style={st.td}><strong>{inv.invoice_number}</strong></td>
                          <td style={st.td}>{inv.bl_number}</td>
                          <td style={st.td}>{inv.consignee_name}</td>
                          <td style={st.td}><strong>{formatMoney(inv.total_amount, invCurr)}</strong></td>
                          <td style={st.td}>
                            <span style={{ ...st.badge, backgroundColor: invCurr === 'SYP' ? '#fef3c7' : '#e0f2fe', color: invCurr === 'SYP' ? '#92400e' : '#0369a1' }}>
                              {invCurr === 'SYP' ? 'ليرة سورية' : 'دولار أمريكي'}
                            </span>
                          </td>
                          <td style={st.td}>
                            {inv.payment_status === 'PAID' && <span style={{ ...st.badge, backgroundColor: '#dcfce7', color: '#15803d' }}>مدفوعة</span>}
                            {inv.payment_status === 'UNPAID' && <span style={{ ...st.badge, backgroundColor: '#fef3c7', color: '#b45309' }}>غير مدفوعة</span>}
                            {inv.payment_status === 'CANCELLED' && <span style={{ ...st.badge, backgroundColor: '#fee2e2', color: '#b91c1c' }}>ملغاة</span>}
                          </td>
                          <td style={st.td}>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                onClick={() => handlePrintInvoice(inv)}
                                style={{ ...st.actBtn, backgroundColor: '#e0f2fe', color: '#0369a1' }}
                              >
                                <Printer size={13} /> طباعة
                              </button>
                              {inv.payment_status === 'UNPAID' && (
                                <>
                                  <button
                                    onClick={() => handleInvoiceStatus(inv.id, inv.invoice_number, 'PAID')}
                                    style={{ ...st.actBtn, backgroundColor: '#dcfce7', color: '#15803d' }}
                                  >
                                    <CheckCircle size={13} /> تحصيل
                                  </button>
                                  <button
                                    onClick={() => handleInvoiceStatus(inv.id, inv.invoice_number, 'CANCELLED')}
                                    style={{ ...st.actBtn, backgroundColor: '#fee2e2', color: '#b91c1c' }}
                                  >
                                    <XCircle size={13} /> إلغاء
                                  </button>
                                </>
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
        </>
      ) : (
        <div style={st.card}>
          <h4 style={st.cardTitle}><Tag size={18} /> إدارة بنود التعرفة والرسوم المرفئية</h4>
          <form onSubmit={handleAddTariff} style={{ ...st.row, marginBottom: '20px' }}>
            <input
              style={st.input}
              placeholder="الرمز (مثل: CONTAINER_20_DAY)"
              value={tariffForm.service_code}
              onChange={(e) => setTariffForm({ ...tariffForm, service_code: e.target.value })}
              required
            />
            <input
              style={{ ...st.input, flex: 2 }}
              placeholder="وصف الرسم بالعربية"
              value={tariffForm.description_ar}
              onChange={(e) => setTariffForm({ ...tariffForm, description_ar: e.target.value })}
              required
            />
            <select
              style={st.input}
              value={tariffForm.unit_type}
              onChange={(e) => setTariffForm({ ...tariffForm, unit_type: e.target.value })}
            >
              <option value="UNIT">لكل وحدة/حاوية (UNIT)</option>
              <option value="TON">لكل طن (TON)</option>
              <option value="SQM">لكل متر مربع (SQM)</option>
              <option value="HOUR">لكل ساعة (HOUR)</option>
            </select>
            <input
              type="number"
              step="0.01"
              style={st.input}
              placeholder="قيمة الرسم"
              value={tariffForm.rate_amount}
              onChange={(e) => setTariffForm({ ...tariffForm, rate_amount: e.target.value })}
              required
            />
            <select
              style={st.input}
              value={tariffForm.currency}
              onChange={(e) => setTariffForm({ ...tariffForm, currency: e.target.value })}
            >
              <option value="USD">دولار ($)</option>
              <option value="SYP">ليرة سورية (ل.س)</option>
            </select>
            <button type="submit" style={st.btn}><Plus size={15} /> إضافة تعرفة</button>
          </form>

          <table style={st.table}>
            <thead>
              <tr>
                <th style={st.th}>الرمز</th>
                <th style={st.th}>الوصف</th>
                <th style={st.th}>وحدة القياس</th>
                <th style={st.th}>قيمة الرسم</th>
                <th style={st.th}>أيام السماح</th>
                <th style={st.th}>مضاعف التأخير</th>
              </tr>
            </thead>
            <tbody>
              {tariffs.map((t) => (
                <tr key={t.id}>
                  <td style={st.td}><code>{t.service_code}</code></td>
                  <td style={st.td}><strong>{t.description_ar}</strong></td>
                  <td style={st.td}>{t.unit_type}</td>
                  <td style={st.td}><strong>{formatMoney(t.rate_amount, t.currency)}</strong></td>
                  <td style={st.td}>{t.free_grace_days} يوم</td>
                  <td style={st.td}>× {t.overdue_multiplier}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
  lbl: { display: 'block', fontSize: '12px', fontWeight: 'bold', color: '#475569', marginBottom: '4px' },
  input: { padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '14px' },
  btn: {
    display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#0284c7',
    color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold'
  },
  secBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#f1f5f9',
    color: '#334155', border: '1px solid #cbd5e1', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px'
  },
  delBtn: { backgroundColor: '#fee2e2', color: '#b91c1c', border: 'none', padding: '8px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' },
  table: { width: '100%', borderCollapse: 'collapse', textAlign: 'right' },
  th: { padding: '12px', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '13px' },
  td: { padding: '12px', borderBottom: '1px solid #f1f5f9', fontSize: '14px' },
  badge: { padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 'bold' },
  actBtn: {
    display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none',
    padding: '6px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold'
  }
};