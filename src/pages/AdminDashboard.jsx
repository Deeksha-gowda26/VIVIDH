import React, { useState, useEffect, useCallback } from 'react';
import { Users, Store, Package, TrendingUp, MessageSquare, ShoppingBag, UserCircle, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import '../styles/AdminPanel.css';

const API = 'http://localhost:5000/api';

// Small helper: GET json from the backend
const getJSON = async (path) => {
  const res = await fetch(`${API}${path}`);
  return res.json();
};

const ACTIVITY_ICONS = { user: Users, seller: Store, product: Package, order: ShoppingBag };

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Load real numbers from the server (also called again after approving/rejecting)
  const loadDashboard = useCallback(async () => {
    try {
      const data = await getJSON('/admin/dashboard-stats');
      if (!data.success) throw new Error(data.message);
      setStats(data.stats);
      setRecentActivity(data.recentActivity || []);
      setError('');
    } catch (err) {
      console.error(err);
      setError('Could not load dashboard data. Is the backend (node server.js) running?');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  if (loading) {
    return <div className="admin-dashboard" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}><h3>Loading Dashboard...</h3></div>;
  }

  const s = stats || {};
  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'products', label: 'Products', badge: s.pendingProducts },
    { key: 'sellers', label: 'Sellers', badge: s.pendingSellers },
    { key: 'orders', label: 'Orders' },
    { key: 'support', label: 'Support Tickets' },
    { key: 'users', label: 'Users' },
    { key: 'analytics', label: 'Analytics' }
  ];

  return (
    <div className="admin-dashboard">
      <div className="admin-header">
        <h1>Admin Dashboard</h1>
        <div className="admin-profile">
          <UserCircle size={40} color="#667eea" />
          <span>Admin User</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="admin-nav-tabs">
        {tabs.map(tab => (
          <button
            key={tab.key}
            className={`nav-tab ${activeTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
            {tab.badge > 0 && (
              <span style={{ marginLeft: '0.5rem', background: '#ef4444', color: 'white', borderRadius: '999px', padding: '0.1rem 0.5rem', fontSize: '0.75rem', fontWeight: 700 }}>
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <div className="admin-content" style={{ color: '#dc2626' }}>{error}</div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && stats && (
        <div className="admin-content">
          <h2>Dashboard Overview</h2>

          {/* Pending approvals call-to-action */}
          {s.pendingProducts > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: '12px', padding: '1rem 1.25rem', marginBottom: '1.5rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#92400e' }}>
                <Clock size={20} /> {s.pendingProducts} product{s.pendingProducts > 1 ? 's are' : ' is'} waiting for your approval
              </span>
              <button className="btn-approve" onClick={() => setActiveTab('products')}>Review now</button>
            </div>
          )}

          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon users-icon"><Users size={32} /></div>
              <div className="stat-info">
                <h3>Total Customers</h3>
                <p className="stat-value">{s.totalUsers}</p>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon sellers-icon"><Store size={32} /></div>
              <div className="stat-info">
                <h3>Sellers</h3>
                <p className="stat-value">{s.totalSellers}</p>
                <span className="stat-subtext">{s.pendingSellers} pending</span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon orders-icon"><Package size={32} /></div>
              <div className="stat-info">
                <h3>Products</h3>
                <p className="stat-value">{s.totalProducts}</p>
                <span className="stat-subtext">{s.approvedProducts} live · {s.pendingProducts} pending</span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon orders-icon"><ShoppingBag size={32} /></div>
              <div className="stat-info">
                <h3>Total Orders</h3>
                <p className="stat-value">{s.totalOrders}</p>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon revenue-icon"><TrendingUp size={32} /></div>
              <div className="stat-info">
                <h3>Total Revenue</h3>
                <p className="stat-value">₹{Number(s.totalRevenue || 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon support-icon"><MessageSquare size={32} /></div>
              <div className="stat-info">
                <h3>Support Chats</h3>
                <p className="stat-value">{s.activeChats}</p>
                <span className="stat-subtext">Since server start</span>
              </div>
            </div>
          </div>

          <div className="recent-activity-section">
            <h3>Recent Activity</h3>
            <div className="activity-list">
              {recentActivity.length === 0 && <p className="text-muted">No activity yet.</p>}
              {recentActivity.map((activity) => {
                const Icon = ACTIVITY_ICONS[activity.type] || Package;
                return (
                  <div key={activity.id} className="activity-item">
                    <div className="activity-icon"><Icon size={20} /></div>
                    <div className="activity-details">
                      <p>{activity.message}</p>
                      <span className="activity-time">{activity.time}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'products' && (
        <div className="admin-content">
          <h2>Product Approval</h2>
          <p className="text-muted" style={{ marginTop: '-0.5rem', marginBottom: '1rem' }}>
            Products added by sellers stay <b>pending</b> until you approve them. Approved products appear in the Marketplace.
          </p>
          <ProductModerationPanel onChange={loadDashboard} />
        </div>
      )}

      {activeTab === 'sellers' && (
        <div className="admin-content">
          <h2>Seller Management</h2>
          <SellerVerificationPanel onChange={loadDashboard} />
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="admin-content">
          <h2>Orders</h2>
          <p className="text-muted" style={{ marginTop: '-0.5rem', marginBottom: '1rem' }}>
            Each seller processes the orders for their own products from their Seller Dashboard. You can view every order and its invoice here.
          </p>
          <OrderManagementPanel />
        </div>
      )}

      {activeTab === 'support' && (
        <div className="admin-content">
          <h2>Customer Support</h2>
          <SupportTicketsPanel />
        </div>
      )}

      {activeTab === 'users' && (
        <div className="admin-content">
          <h2>Customers</h2>
          <UserManagementPanel />
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="admin-content">
          <h2>Analytics & Reports</h2>
          <AnalyticsPanel />
        </div>
      )}
    </div>
  );
}

// ---------- shared small pieces ----------
const Empty = ({ text }) => <p className="text-muted" style={{ padding: '1rem 0' }}>{text}</p>;
const Loading = ({ text }) => <div style={{ padding: '2rem', textAlign: 'center' }}>{text}</div>;

// Filter buttons (Pending / Approved / Rejected / All) with counts
function StatusFilter({ items, value, onChange }) {
  return (
    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
      {['pending', 'approved', 'rejected', 'all'].map(f => (
        <button
          key={f}
          onClick={() => onChange(f)}
          className={`nav-tab ${value === f ? 'active' : ''}`}
          style={{ textTransform: 'capitalize' }}
        >
          {f} ({f === 'all' ? items.length : items.filter(i => i.status === f).length})
        </button>
      ))}
    </div>
  );
}

// ---------- Products: approve -> goes to Marketplace ----------
function ProductModerationPanel({ onChange }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending');

  const loadProducts = useCallback(() => {
    getJSON('/admin/products')
      .then(data => { if (data.success) setProducts(data.products); })
      .catch(err => console.error('Could not load products:', err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadProducts(); }, [loadProducts]);

  const handleAction = async (productId, action) => {
    try {
      const res = await fetch(`${API}/admin/product-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, action })
      });
      const data = await res.json();
      if (!data.success) return alert(data.message || 'Action failed');
      loadProducts();
      onChange && onChange();
    } catch (err) {
      console.error(err);
      alert('Could not reach the server. Is node server.js running?');
    }
  };

  if (loading) return <Loading text="Loading products..." />;
  const shown = filter === 'all' ? products : products.filter(p => p.status === filter);

  return (
    <div className="panel-content">
      <StatusFilter items={products} value={filter} onChange={setFilter} />
      {shown.length === 0 ? <Empty text={`No ${filter === 'all' ? '' : filter} products.`} /> : (
        <table className="admin-table">
          <thead>
            <tr><th>Photo</th><th>Product Name</th><th>Seller</th><th>Price</th><th>Stock</th><th>Date</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {shown.map(product => (
              <tr key={product.id}>
                <td>{product.image ? <img src={product.image} alt="" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6 }} /> : '-'}</td>
                <td>{product.name}</td>
                <td>{product.seller}</td>
                <td>₹{Number(product.price).toLocaleString('en-IN')}</td>
                <td>{product.stock}</td>
                <td>{product.date}</td>
                <td><span className={`status-badge status-${product.status}`}>{product.status}</span></td>
                <td>
                  <div className="action-buttons">
                    {product.status !== 'approved' && <button className="btn-approve" onClick={() => handleAction(product.id, 'approve')}>Approve</button>}
                    {product.status !== 'rejected' && <button className="btn-reject" onClick={() => handleAction(product.id, 'reject')}>Reject</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- Sellers ----------
function SellerVerificationPanel({ onChange }) {
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const loadSellers = useCallback(() => {
    getJSON('/admin/sellers')
      .then(data => { if (data.success) setSellers(data.sellers); })
      .catch(err => console.error('Could not load sellers:', err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadSellers(); }, [loadSellers]);

  const handleAction = async (sellerId, action) => {
    try {
      const res = await fetch(`${API}/admin/seller-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellerId, action })
      });
      const data = await res.json();
      if (!data.success) return alert(data.message || 'Action failed');
      loadSellers();
      onChange && onChange();
    } catch (err) {
      console.error(err);
      alert('Could not reach the server. Is node server.js running?');
    }
  };

  if (loading) return <Loading text="Loading sellers..." />;
  const shown = filter === 'all' ? sellers : sellers.filter(s => s.status === filter);

  return (
    <div className="panel-content">
      <StatusFilter items={sellers} value={filter} onChange={setFilter} />
      {shown.length === 0 ? <Empty text="No sellers here." /> : (
        <table className="admin-table">
          <thead>
            <tr><th>Business Name</th><th>Email</th><th>Phone</th><th>Products</th><th>Joined</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {shown.map(seller => (
              <tr key={seller.id}>
                <td>{seller.name}</td>
                <td>{seller.email}</td>
                <td>{seller.phone || '-'}</td>
                <td>{seller.products}</td>
                <td>{seller.date}</td>
                <td><span className={`status-badge status-${seller.status}`}>{seller.status}</span></td>
                <td>
                  <div className="action-buttons">
                    {seller.status !== 'approved' && <button className="btn-approve" onClick={() => handleAction(seller.id, 'approve')}>Approve</button>}
                    {seller.status !== 'rejected' && <button className="btn-reject" onClick={() => handleAction(seller.id, 'reject')}>Reject</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- Orders: admin VIEWS orders (sellers process them) + invoice ----------
const ORDER_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'];

function OrderManagementPanel() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const loadOrders = useCallback(() => {
    getJSON('/admin/orders')
      .then(data => { if (data.success) setOrders(data.orders); })
      .catch(err => console.error('Could not load orders:', err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadOrders(); }, [loadOrders]);

  const changeStatus = async (order, status) => {
    if (status === order.status) return;
    if (status === 'cancelled' && !window.confirm(`Cancel order ${order.id}? The stock will be given back to the seller.`)) return;
    try {
      const res = await fetch(`${API}/admin/order-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, status })
      });
      const data = await res.json();
      if (!data.success) return alert(data.message || 'Could not update the order');
      loadOrders();
    } catch (err) {
      console.error(err);
      alert('Could not reach the server. Is node server.js running?');
    }
  };

  if (loading) return <Loading text="Loading orders..." />;
  if (orders.length === 0) return <Empty text="No orders yet." />;

  const shown = filter === 'all' ? orders : orders.filter(o => o.status === filter);

  return (
    <div className="panel-content">
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        {['all', ...ORDER_STATUSES].map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`nav-tab ${filter === f ? 'active' : ''}`} style={{ textTransform: 'capitalize' }}>
            {f} ({f === 'all' ? orders.length : orders.filter(o => o.status === f).length})
          </button>
        ))}
      </div>

      {shown.length === 0 ? <Empty text={`No ${filter} orders.`} /> : (
        <table className="admin-table">
          <thead>
            <tr><th>Order ID</th><th>Customer</th><th>Seller</th><th>Items</th><th>Amount</th><th>Payment</th><th>Date</th><th>Status</th><th>Invoice</th></tr>
          </thead>
          <tbody>
            {shown.map(order => {
              // Seller products: the seller processes the order, admin only views.
              // Sample products have no seller account, so admin processes those.
              const locked = !order.adminCanProcess || order.status === 'delivered' || order.status === 'cancelled';
              return (
                <tr key={order.id}>
                  <td>{order.id}</td>
                  <td>{order.customer}</td>
                  <td>{order.seller}</td>
                  <td>{order.items}</td>
                  <td>₹{Number(String(order.amount).replace(/,/g, '')).toLocaleString('en-IN')}</td>
                  <td style={{ textTransform: 'uppercase' }}>{order.paymentMethod || '-'}</td>
                  <td>{order.date}</td>
                  <td>
                    {locked ? (
                      <span className={`status-badge status-${{ delivered: 'approved', cancelled: 'rejected', processing: 'pending', shipped: 'open' }[order.status] || 'pending'}`}>{order.status}</span>
                    ) : (
                      <select
                        value={order.status}
                        onChange={(e) => changeStatus(order, e.target.value)}
                        style={{ padding: '0.4rem', borderRadius: '6px', border: '1px solid #ddd', textTransform: 'capitalize' }}
                      >
                        {ORDER_STATUSES.map(st => <option key={st} value={st}>{st}</option>)}
                      </select>
                    )}
                  </td>
                  <td><button className="btn-view" onClick={() => navigate(`/invoice/${order.id}`)}>Invoice</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ---------- Support ----------
function SupportTicketsPanel() {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getJSON('/admin/support-tickets')
      .then(data => { if (data.success) setTickets(data.tickets); })
      .catch(err => console.error('Could not load tickets:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading text="Loading support chats..." />;
  if (tickets.length === 0) return <Empty text="No support messages yet. (Chats are kept only while the server is running.)" />;

  return (
    <div className="panel-content">
      <table className="admin-table">
        <thead>
          <tr><th>ID</th><th>Customer</th><th>Last Message</th><th>Messages</th><th>Status</th><th>Date</th></tr>
        </thead>
        <tbody>
          {tickets.map(ticket => (
            <tr key={ticket.id}>
              <td>{ticket.id}</td>
              <td>{ticket.customer}</td>
              <td>{ticket.subject}</td>
              <td>{ticket.messages}</td>
              <td><span className={`status-badge status-${ticket.status === 'answered' ? 'approved' : ticket.status}`}>{ticket.status}</span></td>
              <td>{ticket.date}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Customers ----------
function UserManagementPanel() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getJSON('/admin/users')
      .then(data => { if (data.success) setUsers(data.users); })
      .catch(err => console.error('Could not load users:', err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading text="Loading customers..." />;
  if (users.length === 0) return <Empty text="No customers yet." />;

  return (
    <div className="panel-content">
      <table className="admin-table">
        <thead>
          <tr><th>Name</th><th>Email</th><th>Joined</th><th>Status</th></tr>
        </thead>
        <tbody>
          {users.map(user => (
            <tr key={user.id}>
              <td>{user.name}</td>
              <td>{user.email}</td>
              <td>{user.joined}</td>
              <td><span className={`status-badge status-${user.status}`}>{user.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Analytics (real numbers) ----------
function BarChart({ title, data, format = (v) => v }) {
  const max = Math.max(1, ...data.map(d => d.value));
  return (
    <div className="chart-container">
      <h3>{title}</h3>
      <div className="simple-chart">
        {data.map(d => (
          <div key={d.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}>{format(d.value)}</span>
            <div className="chart-bar" title={`${d.label}: ${format(d.value)}`} style={{ width: '100%', height: `${Math.max(4, (d.value / max) * 85)}%` }} />
            <span style={{ fontSize: '0.75rem', marginTop: '0.35rem', textAlign: 'center', textTransform: 'capitalize' }}>{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalyticsPanel() {
  const [data, setData] = useState(null);

  useEffect(() => {
    getJSON('/admin/analytics')
      .then(res => { if (res.success) setData(res); })
      .catch(err => console.error('Could not load analytics:', err));
  }, []);

  if (!data) return <Loading text="Loading analytics..." />;

  return (
    <div className="analytics-panel">
      <BarChart title="Sales - last 7 days (₹)" data={data.salesByDay} format={(v) => `₹${v.toLocaleString('en-IN')}`} />
      <BarChart title="New users & sellers - last 4 weeks" data={data.usersByWeek} />
      <BarChart title="Products by status" data={data.productsByStatus} />
    </div>
  );
}
