import React, { useState, useEffect } from 'react';
import {
  Anchor,
  Container,
  Truck,
  Wrench,
  FileCheck,
  Receipt,
  ShieldCheck,
  LogOut,
  LayoutDashboard,
  Activity,
  Users
} from 'lucide-react';
import VesselsModule from './components/VesselsModule';
import YardModule from './components/YardModule';
import CustomsModule from './components/CustomsModule';
import BillingModule from './components/BillingModule';
import GatesModule from './components/GatesModule';
import EquipmentModule from './components/EquipmentModule';
import SecurityModule from './components/SecurityModule';
import UsersModule from './components/UsersModule';
import ProfileModal from './components/ProfileModal';
import { KeyRound } from 'lucide-react';

const API_URL = '/api';

const ALL_ROLES = [
  'SUPER_ADMIN',
  'MARINE_OPS',
  'YARD_PLANNER',
  'CUSTOMS_OFFICER',
  'ACCOUNTANT',
  'GATE_SECURITY'
];

const MODULES = [
  { id: 'dashboard', title: 'لوحة القيادة والمراقبة', icon: LayoutDashboard, roles: ALL_ROLES },
  { id: 'vessels', title: 'إدارة السفن والأرصفة', icon: Anchor, roles: ['SUPER_ADMIN', 'MARINE_OPS'] },
  { id: 'yard', title: 'الساحات والمستودعات', icon: Container, roles: ['SUPER_ADMIN', 'YARD_PLANNER', 'MARINE_OPS'] },
  { id: 'customs', title: 'الجمارك والتخليص', icon: FileCheck, roles: ['SUPER_ADMIN', 'CUSTOMS_OFFICER'] },
  { id: 'billing', title: 'الفوترة والمالية', icon: Receipt, roles: ['SUPER_ADMIN', 'ACCOUNTANT'] },
  { id: 'gates', title: 'البوابات وميزان القبان', icon: Truck, roles: ['SUPER_ADMIN', 'GATE_SECURITY'] },
  { id: 'equipment', title: 'المعدات والآليات', icon: Wrench, roles: ['SUPER_ADMIN', 'YARD_PLANNER', 'MARINE_OPS'] },
  { id: 'security', title: 'الأمن والتصاريح الديناميكية', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'GATE_SECURITY'] },
  { id: 'users', title: 'إدارة الموظفين والصلاحيات', icon: Users, roles: ['SUPER_ADMIN'] },
];

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('port_token') || '');
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('port_user') || 'null'));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [stats, setStats] = useState({
    berthedVessels: 0,
    containersInYard: 0,
    bulkTonsInStorage: 0,
    dailyRevenueUsd: 0,
    dailyRevenueSyp: 0,
    activeGatePasses: 0,
  });

  useEffect(() => {
    if (!token) return;
    const origFetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await origFetch(...args);
      const url = typeof args[0] === "string" ? args[0] : (args[0]?.url || "");
      if (response.status === 401 && url.includes("/api/") && !url.includes("/auth/login")) {
        handleLogout();
      }
      return response;
    };
    const interval = setInterval(() => {
      fetchStats();
    }, 5000);
    return () => {
      window.fetch = origFetch;
      clearInterval(interval);
    };
  }, [token]);

  useEffect(() => {
    if (token) {
      fetchStats();
    }
  }, [token]);

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_URL}/dashboard/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        handleLogout();
        return;
      }
      const data = await res.json();
      if (data && typeof data === 'object') {
        setStats((prev) => ({ ...prev, ...data }));
      }
    } catch (err) {
      console.error('خطأ في الاتصال بالخادم:', err);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'فشل تسجيل الدخول');
        return;
      }
      localStorage.setItem('port_token', data.token);
      localStorage.setItem('port_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setActiveTab('dashboard');
    } catch (err) {
      setError('تعذر الاتصال بخادم الميناء الداخلي');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('port_token');
    localStorage.removeItem('port_user');
    setToken('');
    setUser(null);
    setActiveTab('dashboard');
  };

  if (!token || !user) {
    return (
      <div style={styles.loginWrapper}>
        <div style={styles.loginCard}>
          <div style={styles.loginHeader}>
            <Anchor size={42} color="#0284c7" />
            <h2 style={{ margin: '10px 0 4px', color: '#0f172a' }}>منظومة إدارة الميناء البحري</h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>البوابة الداخلية للموظفين والمشغلين</p>
          </div>

          {error && <div style={styles.errorBox}>{error}</div>}

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={styles.label}>اسم المستخدم الوظيفي</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="مثال: admin"
                style={styles.input}
                required
              />
            </div>
            <div>
              <label style={styles.label}>كلمة المرور</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                style={styles.input}
                required
              />
            </div>
            <button type="submit" style={styles.primaryBtn}>تسجيل الدخول للنظام</button>
          </form>
        </div>
      </div>
    );
  }

  const currentRole =
    (user.username === 'admin' || user.id === 1)
      ? 'SUPER_ADMIN'
      : (user.role_code || user.role || '');

  const visibleModules = MODULES.filter((mod) => mod.roles.includes(currentRole));

  const isTabAllowed = visibleModules.some((m) => m.id === activeTab);
  const currentTab = isTabAllowed ? activeTab : 'dashboard';

  const activeModuleObj = visibleModules.find((m) => m.id === currentTab);
  const activeTitle = activeModuleObj ? activeModuleObj.title : 'لوحة القيادة والمراقبة';

  const usdValue = stats.dailyRevenueUsd !== undefined ? stats.dailyRevenueUsd : (stats.dailyRevenue || 0);
  const sypValue = stats.dailyRevenueSyp !== undefined ? stats.dailyRevenueSyp : 0;

  return (
    <div style={styles.appLayout}>
      <aside style={styles.sidebar}>
        <div style={styles.brandBox}>
          <Anchor size={28} color="#38bdf8" />
          <div>
            <div style={{ fontWeight: 'bold', fontSize: '16px' }}>إدارة الميناء (PMS)</div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>النظام الحكومي الموحد</div>
          </div>
        </div>

        <nav style={styles.navList}>
          {visibleModules.map((mod) => {
            const Icon = mod.icon;
            const active = currentTab === mod.id;
            return (
              <button
                key={mod.id}
                onClick={() => setActiveTab(mod.id)}
                style={{
                  ...styles.navItem,
                  backgroundColor: active ? '#1e293b' : 'transparent',
                  borderRight: active ? '4px solid #38bdf8' : '4px solid transparent',
                  color: active ? '#ffffff' : '#cbd5e1',
                }}
              >
                <Icon size={19} />
                <span>{mod.title}</span>
              </button>
            );
          })}
        </nav>

        <div style={styles.userFooter}>
          <div style={{ fontSize: '13px', fontWeight: 'bold' }}>{user.full_name}</div>
          <div style={{ fontSize: '11px', color: '#38bdf8', marginBottom: '10px' }}>
            {user.role_name || currentRole}
          </div>
                    <button
            onClick={() => setShowProfileModal(true)}
            style={{
              width: "100%",
              padding: "8px",
              marginBottom: "8px",
              borderRadius: "6px",
              border: "1px solid #334155",
              backgroundColor: "#1e293b",
              color: "#e2e8f0",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "6px",
              cursor: "pointer",
              fontSize: "13px"
            }}
          >
            <KeyRound size={15} />
            <span>إعدادات الحساب</span>
          </button>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            <LogOut size={16} />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      <main style={styles.mainContent}>
        <header style={styles.topBar}>
          <h3 style={{ margin: 0, color: '#0f172a' }}>{activeTitle}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#16a34a', fontSize: '13px' }}>
            <Activity size={16} />
            <span>الخادم الداخلي متصل (On-Premise)</span>
          </div>
        </header>

        {currentTab === 'dashboard' ? (
          <div>
            <div style={styles.kpiGrid}>
              <KpiCard title="السفن الراسية حالياً" value={stats.berthedVessels} unit="سفينة" color="#0284c7" />
              <KpiCard title="الحاويات في الساحات" value={stats.containersInYard} unit="حاوية" color="#0d9488" />
              <KpiCard title="رصيد البضائع السائبة" value={stats.bulkTonsInStorage} unit="طن" color="#d97706" />
              <KpiCard title="تصاريح البوابة النشطة" value={stats.activeGatePasses} unit="تصريح" color="#7c3aed" />
              <KpiCard title="إيرادات اليوم (دولار)" value={usdValue} unit="$" color="#16a34a" />
              <KpiCard title="إيرادات اليوم (ليرة سورية)" value={sypValue} unit="ل.س" color="#059669" />
            </div>

            <div style={styles.infoPanel}>
              <h4 style={{ marginTop: 0, color: '#0f172a' }}>مرحباً، {user.full_name}</h4>
              <p style={{ color: '#475569', lineHeight: '1.7', marginBottom: 0 }}>
                تم تخصيص القائمة الجانبية تلقائياً لعرض الوحدات التشغيلية المصرح بها لدورك الوظيفي ({user.role_name || currentRole}).
              </p>
            </div>
          </div>
        ) : currentTab === 'vessels' ? (
          <VesselsModule token={token} onDataChanged={fetchStats} />
        ) : currentTab === 'yard' ? (
          <YardModule token={token} onDataChanged={fetchStats} />
        ) : currentTab === 'customs' ? (
          <CustomsModule token={token} />
        ) : currentTab === 'billing' ? (
          <BillingModule token={token} onDataChanged={fetchStats} />
        ) : currentTab === 'gates' ? (
          <GatesModule token={token} onDataChanged={fetchStats} />
        ) : currentTab === 'equipment' ? (
          <EquipmentModule token={token} />
        ) : currentTab === 'security' ? (
          <SecurityModule token={token} />
        ) : currentTab === 'users' && currentRole === 'SUPER_ADMIN' ? (
          <UsersModule token={token} />
        ) : null}
      </main>

      {showProfileModal && (
        <ProfileModal
          user={user}
          token={token}
          onClose={() => setShowProfileModal(false)}
          onProfileUpdated={(newToken, updatedUser) => {
            localStorage.setItem("port_token", newToken);
            localStorage.setItem("port_user", JSON.stringify(updatedUser));
            setToken(newToken);
            setUser(updatedUser);
          }}
        />
      )}
    </div>
  );
}

function KpiCard({ title, value, unit, color }) {
  const safeFormatted = Number(value || 0).toLocaleString();
  return (
    <div style={{ ...styles.kpiCard, borderTop: `4px solid ${color}` }}>
      <div style={{ fontSize: '13px', color: '#64748b', marginBottom: '8px' }}>{title}</div>
      <div style={{ fontSize: '26px', fontWeight: 'bold', color: '#0f172a' }}>
        {safeFormatted} <span style={{ fontSize: '13px', fontWeight: 'normal', color: '#64748b' }}>{unit}</span>
      </div>
    </div>
  );
}

const styles = {
  loginWrapper: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    padding: '20px'
  },
  loginCard: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '36px',
    width: '100%',
    maxWidth: '400px',
    boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)'
  },
  loginHeader: {
    textAlign: 'center',
    marginBottom: '24px'
  },
  errorBox: {
    backgroundColor: '#fee2e2',
    color: '#b91c1c',
    padding: '10px',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px',
    textAlign: 'center'
  },
  label: {
    display: 'block',
    fontSize: '13px',
    fontWeight: 'bold',
    color: '#334155',
    marginBottom: '6px'
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    fontSize: '14px',
    boxSizing: 'border-box'
  },
  primaryBtn: {
    backgroundColor: '#0284c7',
    color: '#ffffff',
    border: 'none',
    padding: '12px',
    borderRadius: '6px',
    fontSize: '15px',
    fontWeight: 'bold',
    cursor: 'pointer',
    marginTop: '8px'
  },
  appLayout: {
    display: 'flex',
    minHeight: '100vh'
  },
  sidebar: {
    width: '260px',
    backgroundColor: '#0f172a',
    color: '#ffffff',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between'
  },
  brandBox: {
    padding: '20px',
    borderBottom: '1px solid #1e293b',
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  navList: {
    display: 'flex',
    flexDirection: 'column',
    padding: '12px 0',
    flex: 1
  },
  navItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px 20px',
    border: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    textAlign: 'right',
    width: '100%'
  },
  userFooter: {
    padding: '16px 20px',
    borderTop: '1px solid #1e293b',
    backgroundColor: '#020617'
  },
  logoutBtn: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    width: '100%',
    padding: '8px',
    backgroundColor: '#dc2626',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '13px'
  },
  mainContent: {
    flex: 1,
    padding: '24px',
    overflowY: 'auto'
  },
  topBar: {
    backgroundColor: '#ffffff',
    padding: '16px 24px',
    borderRadius: '10px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '16px',
    marginBottom: '24px'
  },
  kpiCard: {
    backgroundColor: '#ffffff',
    padding: '20px',
    borderRadius: '10px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  },
  infoPanel: {
    backgroundColor: '#ffffff',
    padding: '24px',
    borderRadius: '10px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
  }
};