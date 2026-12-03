import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash2, TrendingUp } from 'lucide-react';

export default function SellerDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('products');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [addQty, setAddQty] = useState({}); // productId -> quantity typed in "Add stock"

  // Redirect if not a seller
  useEffect(() => {
    if (user && user.role !== 'seller') {
      navigate('/');
    }
  }, [user, navigate]);

  // Fetch seller products
  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const response = await fetch('http://localhost:5000/api/seller/products', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (result.success) {
        setProducts(result.products);
      } else {
        setError(result.message || 'Failed to load products');
      }
    } catch (err) {
      setError('Error loading products');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Seller adds more pieces to a product's stock
  const handleAddStock = async (productId) => {
    const quantity = parseInt(addQty[productId], 10);
    if (!quantity || quantity < 1) {
      setError('Enter how many pieces to add (1 or more).');
      return;
    }
    try {
      const response = await fetch(`http://localhost:5000/api/seller/products/${productId}/add-stock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ quantity })
      });
      const result = await response.json();
      if (result.success) {
        setProducts(products.map(p => (p.id === productId ? result.product : p)));
        setAddQty({ ...addQty, [productId]: '' });
        setError('');
      } else {
        setError(result.message || 'Failed to add stock');
      }
    } catch (err) {
      setError('Error adding stock');
      console.error(err);
    }
  };

  const handleDeleteProduct = async (productId) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`http://localhost:5000/api/seller/products/${productId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const result = await response.json();
      if (result.success) {
        setProducts(products.filter(p => p.id !== productId));
      } else {
        setError(result.message || 'Failed to delete product');
      }
    } catch (err) {
      setError('Error deleting product');
      console.error(err);
    }
  };

  if (!user || user.role !== 'seller') {
    return null;
  }

  return (
    <div className="seller-dashboard" style={{ maxWidth: '1200px', margin: '0 auto', padding: '2rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 'bold' }}>Seller Dashboard</h1>
        <button
          onClick={() => navigate('/sell')}
          style={{
            background: 'linear-gradient(90deg, #667eea 0%, #764ba2 100%)',
            color: '#fff',
            border: 'none',
            padding: '0.75rem 1.5rem',
            borderRadius: '8px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontWeight: '600'
          }}
        >
          <Plus size={20} />
          Add New Product
        </button>
      </div>

      {error && (
        <div style={{
          padding: '1rem',
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          borderRadius: '8px',
          color: '#dc2626',
          marginBottom: '1rem'
        }}>
          {error}
        </div>
      )}

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
        <div style={{
          background: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.07)'
        }}>
          <div style={{ color: '#666', fontSize: '0.875rem', marginBottom: '0.5rem' }}>Total Products</div>
          <div style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>{products.length}</div>
        </div>
        <div style={{
          background: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.07)'
        }}>
          <div style={{ color: '#666', fontSize: '0.875rem', marginBottom: '0.5rem' }}>Total Stock</div>
          <div style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>{products.reduce((sum, p) => sum + p.stock, 0)}</div>
        </div>
        <div style={{
          background: '#fff',
          padding: '1.5rem',
          borderRadius: '8px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.07)'
        }}>
          <div style={{ color: '#666', fontSize: '0.875rem', marginBottom: '0.5rem' }}>Total Value</div>
          <div style={{ fontSize: '1.875rem', fontWeight: 'bold' }}>₹{(products.reduce((sum, p) => sum + (p.price * p.stock), 0)).toLocaleString()}</div>
        </div>
      </div>

      {/* Tabs: Products / Orders */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {[['products', 'Your Products'], ['orders', 'Orders to Process']].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            style={{
              padding: '0.6rem 1.2rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600,
              border: activeTab === key ? 'none' : '1px solid #ddd',
              background: activeTab === key ? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' : '#fff',
              color: activeTab === key ? '#fff' : '#333'
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'orders' && <SellerOrdersPanel />}

      {/* Products List */}
      {activeTab === 'products' && (
      <div style={{
        background: '#fff',
        borderRadius: '8px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.07)',
        overflow: 'hidden'
      }}>
        <h2 style={{ padding: '1.5rem', borderBottom: '1px solid #e0e0e0', margin: 0 }}>Your Products</h2>
        {loading ? (
          <div style={{ padding: '2rem', textAlign: 'center' }}>Loading products...</div>
        ) : products.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>
            No products yet. Click "Add New Product" to get started!
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f9f9f9', borderBottom: '2px solid #e0e0e0' }}>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Product Name</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Price</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Stock</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Category</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Status</th>
                  <th style={{ padding: '1rem', textAlign: 'left', fontWeight: '600' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map(product => (
                  <tr key={product.id} style={{ borderBottom: '1px solid #e0e0e0' }}>
                    <td style={{ padding: '1rem' }}>{product.name}</td>
                    <td style={{ padding: '1rem' }}>₹{product.price}</td>
                    <td style={{ padding: '1rem' }}>
                      <div style={{ fontWeight: 600, color: product.stock === 0 ? '#dc2626' : product.stock <= 5 ? '#d97706' : 'inherit' }}>
                        {product.stock === 0 ? 'Out of stock' : product.stock}
                      </div>
                      <div style={{ display: 'flex', gap: '0.25rem', marginTop: '0.4rem' }}>
                        <input
                          type="number" min="1" placeholder="+ qty"
                          value={addQty[product.id] || ''}
                          onChange={(e) => setAddQty({ ...addQty, [product.id]: e.target.value })}
                          style={{ width: '70px', padding: '0.3rem', border: '1px solid #ddd', borderRadius: '6px' }}
                        />
                        <button
                          onClick={() => handleAddStock(product.id)}
                          style={{ padding: '0.3rem 0.6rem', border: 'none', borderRadius: '6px', background: '#667eea', color: 'white', cursor: 'pointer', fontSize: '0.8rem' }}
                        >
                          Add stock
                        </button>
                      </div>
                    </td>
                    <td style={{ padding: '1rem', textTransform: 'capitalize' }}>{product.category}</td>
                    <td style={{ padding: '1rem' }}>
                      <span style={{
                        padding: '0.25rem 0.75rem',
                        background: product.status === 'approved' ? '#d4edda' : product.status === 'pending' ? '#fff3cd' : '#f8d7da',
                        color: product.status === 'approved' ? '#155724' : product.status === 'pending' ? '#856404' : '#721c24',
                        borderRadius: '4px',
                        fontSize: '0.875rem',
                        fontWeight: '500',
                        textTransform: 'capitalize'
                      }}>
                        {product.status}
                      </span>
                    </td>
                    <td style={{ padding: '1rem' }}>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => handleDeleteProduct(product.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#dc2626',
                            cursor: 'pointer',
                            padding: '0.5rem',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                          title="Delete product"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}
    </div>
  );
}

// ---------- Orders for this seller's products: the seller processes them ----------
const ORDER_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'];

function SellerOrdersPanel() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  const loadOrders = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/seller/orders', {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      if (data.success) setOrders(data.orders);
      else setMessage(data.message || 'Could not load orders');
    } catch (err) {
      console.error(err);
      setMessage('Could not reach the server. Is node server.js running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadOrders(); }, []);

  const changeStatus = async (order, status) => {
    if (status === order.status) return;
    if (status === 'cancelled' && !window.confirm(`Cancel order ${order.id}? The stock will go back to your product.`)) return;
    try {
      const res = await fetch('http://localhost:5000/api/seller/order-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify({ orderId: order.id, status })
      });
      const data = await res.json();
      setMessage(data.success ? '' : (data.message || 'Could not update the order'));
      loadOrders();
    } catch (err) {
      console.error(err);
      setMessage('Could not reach the server. Is node server.js running?');
    }
  };

  const cell = { padding: '1rem', textAlign: 'left', verticalAlign: 'top' };

  return (
    <div style={{ background: '#fff', borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.07)', overflow: 'hidden' }}>
      <h2 style={{ padding: '1.5rem', borderBottom: '1px solid #e0e0e0', margin: 0 }}>Orders to Process</h2>
      {message && <div style={{ padding: '1rem 1.5rem', color: '#dc2626' }}>{message}</div>}
      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center' }}>Loading orders...</div>
      ) : orders.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>No orders for your products yet.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f8f9fa', borderBottom: '2px solid #e0e0e0' }}>
                {['Order', 'Customer', 'Items', 'Ship To', 'Amount', 'Payment', 'Date', 'Status', 'Invoice'].map(h => (
                  <th key={h} style={{ ...cell, fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map(order => {
                const locked = order.status === 'delivered' || order.status === 'cancelled';
                return (
                  <tr key={order.id} style={{ borderBottom: '1px solid #e0e0e0' }}>
                    <td style={cell}>{order.id}</td>
                    <td style={cell}>{order.customer}</td>
                    <td style={cell}>{order.items}</td>
                    <td style={cell}>{order.address || '-'}</td>
                    <td style={cell}>₹{Number(String(order.amount).replace(/,/g, '')).toLocaleString('en-IN')}</td>
                    <td style={{ ...cell, textTransform: 'uppercase' }}>{order.paymentMethod || '-'}</td>
                    <td style={cell}>{order.date}</td>
                    <td style={cell}>
                      {locked ? (
                        <span style={{
                          padding: '0.25rem 0.75rem', borderRadius: '4px', fontWeight: 600, textTransform: 'capitalize',
                          background: order.status === 'delivered' ? '#d4edda' : '#f8d7da',
                          color: order.status === 'delivered' ? '#155724' : '#721c24'
                        }}>{order.status}</span>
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
                    <td style={cell}>
                      <button
                        onClick={() => navigate(`/invoice/${order.id}`)}
                        style={{ padding: '0.4rem 0.8rem', border: '1px solid #667eea', color: '#667eea', background: '#fff', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        Invoice
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
